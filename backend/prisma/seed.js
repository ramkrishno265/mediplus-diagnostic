const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

async function main() {
  const password = await bcrypt.hash('Password@123', 10);

  // 1. Branches
  const dhakaMain = await prisma.branch.create({
    data: { name: 'Mirpur Main Branch', address: 'Mirpur 10, Dhaka', phone: '01700000001' }
  });
  const dhanmondi = await prisma.branch.create({
    data: { name: 'Dhanmondi Branch', address: 'Road 27, Dhanmondi, Dhaka', phone: '01700000002' }
  });

  // 2. Admin, Receptionist, Lab Tech
  await prisma.user.create({
    data: { name: 'System Admin', email: 'admin@mediplus.com', password, role: 'ADMIN' }
  });
  await prisma.user.create({
    data: { name: 'Mirpur Reception', email: 'reception@mediplus.com', password, role: 'RECEPTIONIST', branchId: dhakaMain.id }
  });
  await prisma.user.create({
    data: { name: 'Lab Technician', email: 'lab@mediplus.com', password, role: 'LAB_TECH', branchId: dhakaMain.id }
  });

  // 3. Doctor + Schedule
  const doctorUser = await prisma.user.create({
    data: {
      name: 'Dr. Mahmud Hasan',
      email: 'doctor@mediplus.com',
      password,
      role: 'DOCTOR',
      branchId: dhakaMain.id,
      doctorProfile: {
        create: {
          specialization: 'Medicine & Cardiology',
          consultationFee: 1000,
          schedules: {
            create: [
              { branchId: dhakaMain.id, dayOfWeek: new Date().getDay(), startTime: '09:00', endTime: '17:00', slotMins: 15 },
              { branchId: dhanmondi.id, dayOfWeek: (new Date().getDay() + 1) % 7, startTime: '10:00', endTime: '14:00', slotMins: 15 }
            ]
          }
        }
      }
    }
  });

  // 4. Patient (Centralized ID)
  await prisma.user.create({
    data: {
      name: 'Arif Ahmed',
      email: 'patient@mediplus.com',
      phone: '01711111111',
      password,
      role: 'PATIENT',
      patientProfile: {
        create: { patientCode: 'PAT-1001', gender: 'Male', bloodGroup: 'B+' }
      }
    }
  });

  console.log('Seed completed! Default password for all demo accounts: Password@123');
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });