const prisma = require('../lib/prisma');

exports.getAuditLogs = async (req, res) => {
  try {
    const logs = await prisma.auditLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: { user: { select: { name: true, role: true } } }
    });
    res.json(logs);
  } catch (err) {
    res.status(500).json({ message: 'Failed to load audit logs', error: err.message });
  }
};

exports.getNotifications = async (req, res) => {
  try {
    const list = await prisma.notification.findMany({
      where: { userId: req.user.id },
      orderBy: { createdAt: 'desc' }
    });
    res.json(list);
  } catch (err) {
    res.status(500).json({ message: 'Failed to load notifications', error: err.message });
  }
};