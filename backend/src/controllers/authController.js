const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const prisma = require('../lib/prisma');

function getJwtSecret() {
  if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET is not configured in environment variables');
  }
  return process.env.JWT_SECRET;
}

function formatUserResponse(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    branch: user.branch || null,
    doctorId: user.doctorProfile?.id || null,
    patientId: user.patientProfile?.id || null,
    patientCode: user.patientProfile?.patientCode || null,
  };
}

function generatePatientCode() {
  const randomPart = Math.floor(1000 + Math.random() * 9000);
  const suffix = Date.now().toString().slice(-3);
  return `PAT-${randomPart}${suffix}`;
}

exports.login = async (req, res) => {
  try {
    const email = req.body?.email?.trim().toLowerCase();
    const password = req.body?.password;

    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    const user = await prisma.user.findUnique({
      where: { email },
      include: { doctorProfile: true, patientProfile: true, branch: true },
    });

    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    const token = jwt.sign(
      { id: user.id, role: user.role, branchId: user.branchId || null, name: user.name },
      getJwtSecret(),
      { expiresIn: '24h' }
    );

    return res.json({
      token,
      user: formatUserResponse(user),
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ message: 'Login failed' });
  }
};

exports.register = async (req, res) => {
  try {
    const name = req.body?.name?.trim();
    const email = req.body?.email?.trim().toLowerCase();
    const phone = req.body?.phone?.trim() || null;
    const password = req.body?.password;
    const gender = req.body?.gender?.trim() || null;
    const bloodGroup = req.body?.bloodGroup?.trim() || null;

    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Name, email, and password are required' });
    }

    if (password.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters' });
    }

    const existing = await prisma.user.findFirst({
      where: {
        OR: [{ email }, ...(phone ? [{ phone }] : [])],
      },
      select: { id: true },
    });

    if (existing) {
      return res.status(409).json({ message: 'An account with this email or phone already exists' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await prisma.user.create({
      data: {
        name,
        email,
        phone,
        password: hashedPassword,
        role: 'PATIENT',
        patientProfile: {
          create: {
            patientCode: generatePatientCode(),
            gender,
            bloodGroup,
          },
        },
      },
      include: { doctorProfile: true, patientProfile: true, branch: true },
    });

    const token = jwt.sign(
      { id: user.id, role: user.role, branchId: null, name: user.name },
      getJwtSecret(),
      { expiresIn: '24h' }
    );

    return res.status(201).json({
      token,
      user: formatUserResponse(user),
    });
  } catch (err) {
    if (err.code === 'P2002') {
      return res.status(409).json({ message: 'Email, phone number, or patient code already in use' });
    }
    console.error('Registration error:', err);
    return res.status(500).json({ message: 'Registration failed' });
  }
};

exports.me = async (req, res) => {
  try {
    if (!req.user?.id) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      include: { doctorProfile: true, patientProfile: true, branch: true },
    });

    if (!user) {
      return res.status(401).json({ message: 'User not found' });
    }

    return res.json({ user: formatUserResponse(user) });
  } catch (err) {
    console.error('Session verify error:', err);
    return res.status(500).json({ message: 'Failed to verify session' });
  }
};

exports.getBranches = async (req, res) => {
  try {
    const branches = await prisma.branch.findMany({
      orderBy: { createdAt: 'asc' },
    });
    return res.json(branches);
  } catch (err) {
    console.error('Branches error:', err);
    return res.status(500).json({ message: 'Failed to load branches' });
  }
};

exports.getDoctors = async (req, res) => {
  try {
    const doctors = await prisma.doctor.findMany({
      include: {
        user: { select: { name: true, email: true } },
        schedules: { include: { branch: true } },
      },
    });
    return res.json(doctors);
  } catch (err) {
    console.error('Doctors error:', err);
    return res.status(500).json({ message: 'Failed to load doctors' });
  }
};