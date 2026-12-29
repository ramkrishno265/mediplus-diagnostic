const prisma = require('../lib/prisma');

const VALID_STATUSES = [
  'BOOKED',
  'WAITING',
  'IN_CONSULTATION',
  'COMPLETED',
  'CANCELLED',
  'NO_SHOW',
];

function getDayBounds(date) {
  const startOfDay = new Date(date);
  startOfDay.setHours(0, 0, 0, 0);

  const endOfDay = new Date(date);
  endOfDay.setHours(23, 59, 59, 999);

  return { startOfDay, endOfDay };
}

async function writeAuditLog(payload) {
  try {
    await prisma.auditLog.create({ data: payload });
  } catch (err) {
    console.error('AuditLog write failed:', err.message);
  }
}

exports.createAppointment = async (req, res) => {
  try {
    const { doctorId, branchId, slotTime, patientId: bodyPatientId } = req.body;
    const slotDate = new Date(slotTime);

    if (!doctorId || !branchId || !slotTime || Number.isNaN(slotDate.getTime())) {
      return res.status(400).json({
        message: 'doctorId, branchId, and valid slotTime are required',
      });
    }

    let patientId = bodyPatientId;
    if (req.user.role === 'PATIENT') {
      const profile = await prisma.patient.findUnique({
        where: { userId: req.user.id },
        select: { id: true },
      });
      if (!profile) {
        return res.status(404).json({ message: 'Patient profile not found' });
      }
      patientId = profile.id;
    } else if (!patientId) {
      return res.status(400).json({ message: 'patientId is required for staff bookings' });
    }

    const [doctor, branch, patient] = await Promise.all([
      prisma.doctor.findUnique({ where: { id: doctorId }, select: { id: true } }),
      prisma.branch.findUnique({ where: { id: branchId }, select: { id: true } }),
      prisma.patient.findUnique({ where: { id: patientId }, select: { id: true } }),
    ]);

    if (!doctor || !branch || !patient) {
      return res.status(400).json({ message: 'Invalid doctor, branch, or patient reference' });
    }

    const { startOfDay, endOfDay } = getDayBounds(slotDate);

    let appointment = null;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        appointment = await prisma.$transaction(
          async (tx) => {
            const existingSlot = await tx.appointment.findFirst({
              where: {
                doctorId,
                branchId,
                slotTime: slotDate,
                status: { notIn: ['CANCELLED'] },
              },
              select: { id: true },
            });

            if (existingSlot) {
              const err = new Error('SLOT_TAKEN');
              err.code = 'SLOT_TAKEN';
              throw err;
            }

            const lastSerial = await tx.appointment.findFirst({
              where: { doctorId, branchId, slotTime: { gte: startOfDay, lte: endOfDay } },
              orderBy: { serialNumber: 'desc' },
              select: { serialNumber: true },
            });

            const nextSerial = (lastSerial?.serialNumber || 0) + 1;

            return tx.appointment.create({
              data: {
                patientId,
                doctorId,
                branchId,
                slotTime: slotDate,
                serialNumber: nextSerial,
                status: 'BOOKED',
              },
              include: {
                patient: { include: { user: { select: { name: true, phone: true } } } },
                doctor: { include: { user: { select: { name: true } } } },
                branch: true,
              },
            });
          },
          { maxWait: 10000, timeout: 15000 }
        );
        break;
      } catch (txErr) {
        if (txErr.code === 'SLOT_TAKEN') {
          return res.status(409).json({ message: 'Slot already booked. Choose another time.' });
        }
        if (txErr.code === 'P2002' && attempt < 2) {
          continue;
        }
        throw txErr;
      }
    }

    await writeAuditLog({
      userId: req.user.id,
      action: 'APPOINTMENT_BOOKED',
      entity: 'Appointment',
      entityId: appointment.id,
      details: JSON.stringify({
        doctorId,
        branchId,
        patientId,
        slotTime: slotDate.toISOString(),
        serialNumber: appointment.serialNumber,
      }),
    });

    const io = req.app.get('io');
    io?.to(`queue:${doctorId}:${branchId}`).emit('queue-updated', { doctorId, branchId });

    return res.status(201).json(appointment);
  } catch (err) {
    if (err.code === 'P2002') {
      return res.status(409).json({ message: 'Slot already booked. Choose another time.' });
    }
    if (err.code === 'P2003') {
      return res.status(400).json({ message: 'Invalid doctor, branch, or patient reference' });
    }
    console.error('Create appointment error:', err);
    return res.status(500).json({ message: 'Failed to book appointment' });
  }
};

exports.getQueue = async (req, res) => {
  try {
    const { doctorId, branchId } = req.query;
    const where = {};
    if (doctorId) where.doctorId = doctorId;
    if (branchId) where.branchId = branchId;

    const list = await prisma.appointment.findMany({
      where,
      orderBy: [{ serialNumber: 'asc' }, { slotTime: 'asc' }],
      include: {
        patient: { include: { user: { select: { name: true, phone: true } } } },
        doctor: { include: { user: { select: { name: true } } } },
        branch: true,
      },
    });

    return res.json(list);
  } catch (err) {
    console.error('Get queue error:', err);
    return res.status(500).json({ message: 'Failed to fetch queue' });
  }
};

exports.updateStatus = async (req, res) => {
  try {
    const { status } = req.body;
    if (!VALID_STATUSES.includes(status)) {
      return res.status(400).json({ message: 'Invalid appointment status' });
    }

    const updated = await prisma.$transaction(
      async (tx) =>
        tx.appointment.update({
          where: { id: req.params.id },
          data: { status, version: { increment: 1 } },
        }),
      { maxWait: 10000, timeout: 15000 }
    );

    await writeAuditLog({
      userId: req.user.id,
      action: `APPOINTMENT_${status}`,
      entity: 'Appointment',
      entityId: updated.id,
      details: JSON.stringify({ status }),
    });

    const io = req.app.get('io');
    io?.to(`queue:${updated.doctorId}:${updated.branchId}`).emit('queue-updated', {
      doctorId: updated.doctorId,
      branchId: updated.branchId,
      updatedId: updated.id,
      status,
    });

    return res.json(updated);
  } catch (err) {
    if (err.code === 'P2025') {
      return res.status(404).json({ message: 'Appointment not found' });
    }
    console.error('Update status error:', err);
    return res.status(500).json({ message: 'Failed to update status' });
  }
};