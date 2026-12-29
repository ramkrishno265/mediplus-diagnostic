const prisma = require('../lib/prisma');

exports.listOrders = async (req, res) => {
  try {
    const where = req.user.role === 'PATIENT' ? { patient: { userId: req.user.id } } : {};
    const orders = await prisma.diagnosticOrder.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        patient: { include: { user: { select: { name: true } } } },
        branch: true,
        approvedBy: { select: { name: true } }
      }
    });
    res.json(orders);
  } catch (err) {
    res.status(500).json({ message: 'Failed to load diagnostics', error: err.message });
  }
};

exports.createOrder = async (req, res) => {
  try {
    const { patientId, branchId, testName, price } = req.body;
    const order = await prisma.diagnosticOrder.create({
      data: { patientId, branchId, testName, price: Number(price), status: 'ORDERED' }
    });

    await prisma.auditLog.create({
      data: {
        userId: req.user.id,
        action: 'ORDER_CREATED',
        entity: 'DiagnosticOrder',
        entityId: order.id,
        details: JSON.stringify({ testName })
      }
    });

    res.status(201).json(order);
  } catch (err) {
    res.status(500).json({ message: 'Failed to create order', error: err.message });
  }
};

exports.updateOrderStatus = async (req, res) => {
  try {
    const { status, resultText } = req.body;
    const data = { status };
    if (resultText !== undefined) data.resultText = resultText;
    if (status === 'APPROVED') {
      data.approvedById = req.user.id;
      data.approvedAt = new Date();
    }

    const order = await prisma.diagnosticOrder.update({
      where: { id: req.params.id },
      data,
      include: { patient: true }
    });

    if (status === 'APPROVED' || status === 'DELIVERED') {
      await prisma.notification.create({
        data: {
          userId: order.patient.userId,
          title: 'Diagnostic Report Ready',
          message: `Your report for ${order.testName} is now ${status}.`,
          channel: 'SMS_SIMULATED'
        }
      });
    }

    await prisma.auditLog.create({
      data: {
        userId: req.user.id,
        action: `REPORT_${status}`,
        entity: 'DiagnosticOrder',
        entityId: order.id
      }
    });

    res.json(order);
  } catch (err) {
    res.status(500).json({ message: 'Failed to update report', error: err.message });
  }
};