require('dotenv').config();
const express = require('express');
const http = require('http');
const cors = require('cors');
const { Server } = require('socket.io');

const authRoutes = require('./routes/authRoutes');
const appointmentRoutes = require('./routes/appointmentRoutes');
const diagnosticRoutes = require('./routes/diagnosticRoutes');
const adminRoutes = require('./routes/adminRoutes');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*', methods: ['GET', 'POST', 'PATCH', 'DELETE'] }
});

app.set('io', io);
app.use(cors());
app.use(express.json());

io.on('connection', (socket) => {
  socket.on('join-queue', ({ doctorId, branchId }) => {
    socket.join(`queue:${doctorId}:${branchId}`);
  });
});

app.use('/api', authRoutes);
app.use('/api/appointments', appointmentRoutes);
app.use('/api/diagnostics', diagnosticRoutes);
app.use('/api', adminRoutes);
app.get('/api/health', (req, res) => res.json({ status: 'ok', timestamp: new Date().toISOString() }));

const PORT = process.env.PORT || 5000;
if (require.main === module) {
  server.listen(PORT, () => console.log(`MediPlus API + Socket.IO running on port ${PORT}`));
}

module.exports = { app, server };