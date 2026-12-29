import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import {
  Activity,
  Bell,
  Building2,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  FileText,
  FlaskConical,
  LogOut,
  PhoneCall,
  ShieldCheck,
  Stethoscope,
  Users,
} from 'lucide-react';
import api from '../api';

function resolveSocketUrl() {
  const raw = (
    import.meta.env.VITE_SOCKET_URL ||
    import.meta.env.VITE_API_URL ||
    'http://localhost:5000'
  ).trim();

  if (!/^https?:\/\//i.test(raw)) {
    return 'http://localhost:5000';
  }

  return raw.replace(/\/api\/?$/i, '').replace(/\/+$/, '');
}

const socket = io(resolveSocketUrl(), {
  autoConnect: false,
  transports: ['websocket', 'polling'],
});

const STATUS_BADGE = {
  BOOKED: 'bg-sky-50 text-sky-700 ring-1 ring-sky-200',
  WAITING: 'bg-amber-50 text-amber-700 ring-1 ring-amber-200',
  IN_CONSULTATION: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
  COMPLETED: 'bg-slate-100 text-slate-700 ring-1 ring-slate-200',
  CANCELLED: 'bg-rose-50 text-rose-700 ring-1 ring-rose-200',
  ORDERED: 'bg-slate-100 text-slate-700 ring-1 ring-slate-200',
  PENDING_APPROVAL: 'bg-amber-50 text-amber-700 ring-1 ring-amber-200',
  APPROVED: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
  DELIVERED: 'bg-teal-50 text-teal-700 ring-1 ring-teal-200',
};

export default function DashboardPage({ user, onLogout }) {
  const [currentUser, setCurrentUser] = useState(user);
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('info');
  const [branches, setBranches] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [selectedBranch, setSelectedBranch] = useState('');
  const [selectedDoctor, setSelectedDoctor] = useState('');
  const [slotTime, setSlotTime] = useState('2026-12-30T10:30');
  const [patientId, setPatientId] = useState('');
  const [queue, setQueue] = useState([]);
  const [orders, setOrders] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [testName, setTestName] = useState('CBC Blood Test');
  const [testPrice, setTestPrice] = useState(800);
  const [bookingLoading, setBookingLoading] = useState(false);

  const selectionRef = useRef({ doctorId: '', branchId: '' });
  selectionRef.current = { doctorId: selectedDoctor, branchId: selectedBranch };

  const notify = (text, type = 'info') => {
    setMessage(text);
    setMessageType(type);
  };

  const loadBaseData = async (activeUser = currentUser) => {
    const [bRes, dRes, oRes, nRes] = await Promise.all([
      api.get('/branches'),
      api.get('/doctors'),
      api.get('/diagnostics'),
      api.get('/notifications'),
    ]);

    const branchList = Array.isArray(bRes.data) ? bRes.data : [];
    const doctorList = Array.isArray(dRes.data) ? dRes.data : [];

    setBranches(branchList);
    setDoctors(doctorList);
    setOrders(Array.isArray(oRes.data) ? oRes.data : []);
    setNotifications(Array.isArray(nRes.data) ? nRes.data : []);

    setSelectedBranch((prev) => prev || activeUser?.branch?.id || branchList[0]?.id || '');
    setSelectedDoctor((prev) => prev || activeUser?.doctorId || doctorList[0]?.id || '');

    if (activeUser?.role === 'ADMIN') {
      const aRes = await api.get('/audit-logs');
      setAuditLogs(Array.isArray(aRes.data) ? aRes.data : []);
    }
  };

  const loadQueue = async (doctorId, branchId) => {
    const params = {};
    if (doctorId) params.doctorId = doctorId;
    if (branchId) params.branchId = branchId;
    const res = await api.get('/appointments/queue', { params });
    setQueue(Array.isArray(res.data) ? res.data : []);
  };

  useEffect(() => {
    let active = true;
    api
      .get('/auth/me')
      .then((res) => {
        if (!active) return;
        const verifiedUser = res.data?.user || user;
        setCurrentUser(verifiedUser);
        localStorage.setItem('user', JSON.stringify(verifiedUser));
        return loadBaseData(verifiedUser);
      })
      .catch((e) => {
        if (!active) return;
        if (e.response?.status !== 401) {
          notify(e.response?.data?.message || e.message || 'Failed to load dashboard', 'error');
        }
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    loadQueue(selectedDoctor, selectedBranch).catch(() => {});

    if (selectedDoctor && selectedBranch) {
      if (!socket.connected) socket.connect();
      socket.emit('join-queue', { doctorId: selectedDoctor, branchId: selectedBranch });
    }

    const onQueueUpdate = (payload) => {
      const { doctorId, branchId } = selectionRef.current;
      if (
        payload?.doctorId &&
        payload?.branchId &&
        doctorId &&
        branchId &&
        (payload.doctorId !== doctorId || payload.branchId !== branchId)
      ) {
        return;
      }
      loadQueue(doctorId, branchId).catch(() => {});
    };

    socket.on('queue-updated', onQueueUpdate);
    return () => {
      socket.off('queue-updated', onQueueUpdate);
    };
  }, [selectedDoctor, selectedBranch]);

  const bookAppointment = async (e) => {
    e.preventDefault();
    if (!selectedDoctor || !selectedBranch) {
      return notify('Please select both a branch and a doctor.', 'error');
    }

    setBookingLoading(true);
    try {
      const payload = {
        doctorId: selectedDoctor,
        branchId: selectedBranch,
        slotTime: new Date(slotTime).toISOString(),
      };
      if (currentUser.role !== 'PATIENT' && patientId.trim()) {
        payload.patientId = patientId.trim();
      }
      const res = await api.post('/appointments', payload);
      notify(`Appointment booked! Serial #${res.data.serialNumber}`, 'success');
      await loadQueue(selectedDoctor, selectedBranch);
    } catch (err) {
      notify(err.response?.data?.message || 'Booking failed', 'error');
    } finally {
      setBookingLoading(false);
    }
  };

  const updateQueueStatus = async (id, status) => {
    try {
      await api.patch(`/appointments/${id}/status`, { status });
      await loadQueue(selectedDoctor, selectedBranch);
      notify(`Queue status updated to ${status}`, 'info');
    } catch (err) {
      notify(err.response?.data?.message || 'Failed to update status', 'error');
    }
  };

  const createOrder = async (e) => {
    e.preventDefault();
    try {
      const targetPatientId =
        currentUser.role === 'PATIENT'
          ? currentUser.patientId
          : patientId.trim() || queue[0]?.patientId;
      if (!targetPatientId) {
        return notify('Provide a Patient ID or book an appointment first.', 'error');
      }
      await api.post('/diagnostics', {
        patientId: targetPatientId,
        branchId: selectedBranch,
        testName,
        price: Number(testPrice),
      });
      const res = await api.get('/diagnostics');
      setOrders(Array.isArray(res.data) ? res.data : []);
      notify('Diagnostic order created', 'success');
    } catch (err) {
      notify(err.response?.data?.message || 'Order failed', 'error');
    }
  };

  const updateOrderStatus = async (id, status) => {
    try {
      await api.patch(`/diagnostics/${id}/status`, {
        status,
        resultText: status === 'PENDING_APPROVAL' ? 'CBC Normal - Demo Report' : undefined,
      });
      const [oRes, nRes] = await Promise.all([api.get('/diagnostics'), api.get('/notifications')]);
      setOrders(Array.isArray(oRes.data) ? oRes.data : []);
      setNotifications(Array.isArray(nRes.data) ? nRes.data : []);
      notify(`Report marked as ${status}`, 'success');
    } catch (err) {
      notify(err.response?.data?.message || 'Report update failed', 'error');
    }
  };

  const activeSerial = queue.find((q) => q.status === 'IN_CONSULTATION')?.serialNumber || '-';
  const waitingCount = queue.filter((q) => ['BOOKED', 'WAITING'].includes(q.status)).length;
  const readyReports = orders.filter((o) => ['APPROVED', 'DELIVERED'].includes(o.status)).length;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-teal-600 text-white flex items-center justify-center shadow-sm">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
                MediPlus Multi-Branch Portal
              </h1>
              <p className="text-xs text-slate-500">
                {currentUser.name} ·{' '}
                <span className="px-1.5 py-0.5 rounded bg-teal-50 text-teal-700 font-semibold">
                  {currentUser.role}
                </span>
                {currentUser.patientCode ? ` · ${currentUser.patientCode}` : ''}
              </p>
            </div>
          </div>

          <button
            onClick={() => {
              socket.disconnect();
              onLogout();
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-medium transition"
          >
            <LogOut className="w-4 h-4" />
            Logout
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {message && (
          <div
            className={`px-4 py-3 rounded-xl text-sm border flex items-center justify-between ${
              messageType === 'error'
                ? 'bg-rose-50 text-rose-700 border-rose-200'
                : messageType === 'success'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-sky-50 text-sky-800 border-sky-200'
            }`}
          >
            <span>{message}</span>
            <button onClick={() => setMessage('')} className="text-xs opacity-70 hover:opacity-100">
              Dismiss
            </button>
          </div>
        )}

        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
            <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
              <span>Now Serving</span>
              <PhoneCall className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900">#{activeSerial}</div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
            <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
              <span>Waiting Queue</span>
              <Users className="w-4 h-4 text-amber-600" />
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900">{waitingCount}</div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
            <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
              <span>Lab Orders</span>
              <FlaskConical className="w-4 h-4 text-teal-600" />
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900">{orders.length}</div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
            <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
              <span>Approved Reports</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900">{readyReports}</div>
          </div>
        </section>

        <section className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarClock className="w-5 h-5 text-teal-600" />
                <h2 className="font-semibold text-slate-900 text-base">Appointment & Live Queue</h2>
              </div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 text-xs font-semibold">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                Live Serial #{activeSerial}
              </span>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div className="relative">
                <Building2 className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <select
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                  value={selectedBranch}
                  onChange={(e) => setSelectedBranch(e.target.value)}
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="relative">
                <Stethoscope className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <select
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                  value={selectedDoctor}
                  onChange={(e) => setSelectedDoctor(e.target.value)}
                >
                  {doctors.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.user?.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <form onSubmit={bookAppointment} className="flex flex-wrap gap-2">
              <input
                type="datetime-local"
                className="flex-1 min-w-[200px] rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                value={slotTime}
                onChange={(e) => setSlotTime(e.target.value)}
              />
              {currentUser.role !== 'PATIENT' && (
                <input
                  className="w-44 rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                  placeholder="Patient ID (optional)"
                  value={patientId}
                  onChange={(e) => setPatientId(e.target.value)}
                />
              )}
              <button
                disabled={bookingLoading || !selectedDoctor || !selectedBranch}
                className="rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white px-4 py-2 text-sm font-medium transition"
              >
                {bookingLoading ? 'Booking...' : 'Book Slot'}
              </button>
            </form>

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              {queue.map((item) => (
                <div
                  key={item.id}
                  className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-sm hover:bg-slate-50"
                >
                  <div className="flex items-center gap-3">
                    <span className="h-8 w-8 rounded-lg bg-slate-900 text-white font-bold text-xs flex items-center justify-center">
                      #{item.serialNumber}
                    </span>
                    <div>
                      <div className="font-medium text-slate-900">{item.patient?.user?.name}</div>
                      <div className="text-xs text-slate-500">
                        {new Date(item.slotTime).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-medium ${
                        STATUS_BADGE[item.status] || 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {item.status}
                    </span>
                    {['RECEPTIONIST', 'DOCTOR', 'ADMIN'].includes(currentUser.role) && (
                      <>
                        <button
                          onClick={() => updateQueueStatus(item.id, 'IN_CONSULTATION')}
                          className="text-xs px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 font-medium"
                        >
                          Call
                        </button>
                        <button
                          onClick={() => updateQueueStatus(item.id, 'COMPLETED')}
                          className="text-xs px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-medium"
                        >
                          Done
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
              {queue.length === 0 && (
                <p className="p-6 text-center text-sm text-slate-400">
                  No appointments in queue for this selection.
                </p>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 space-y-6">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-teal-600" />
                <h2 className="font-semibold text-slate-900 text-base">Diagnostic Orders & Reports</h2>
              </div>

              {['RECEPTIONIST', 'ADMIN', 'LAB_TECH'].includes(currentUser.role) && (
                <form onSubmit={createOrder} className="flex flex-wrap gap-2">
                  <input
                    className="flex-1 min-w-[140px] rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                    value={testName}
                    onChange={(e) => setTestName(e.target.value)}
                    placeholder="Test name"
                  />
                  <input
                    type="number"
                    className="w-24 rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                    value={testPrice}
                    onChange={(e) => setTestPrice(e.target.value)}
                  />
                  <button className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 text-sm font-medium">
                    Add Order
                  </button>
                </form>
              )}

              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {orders.map((o) => (
                  <div key={o.id} className="p-3.5 flex items-center justify-between gap-2 text-sm">
                    <div>
                      <div className="font-medium text-slate-900">{o.testName}</div>
                      <div className="text-xs text-slate-500">
                        {o.patient?.user?.name} · {o.branch?.name} · ৳{o.price}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                          STATUS_BADGE[o.status] || 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {o.status}
                      </span>
                      {['LAB_TECH', 'ADMIN'].includes(currentUser.role) && o.status === 'ORDERED' && (
                        <button
                          onClick={() => updateOrderStatus(o.id, 'PENDING_APPROVAL')}
                          className="text-xs px-2 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 font-medium"
                        >
                          Ready
                        </button>
                      )}
                      {['DOCTOR', 'ADMIN'].includes(currentUser.role) &&
                        o.status === 'PENDING_APPROVAL' && (
                          <button
                            onClick={() => updateOrderStatus(o.id, 'APPROVED')}
                            className="text-xs px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-medium"
                          >
                            Approve
                          </button>
                        )}
                    </div>
                  </div>
                ))}
                {orders.length === 0 && (
                  <p className="p-5 text-center text-sm text-slate-400">No diagnostic orders yet.</p>
                )}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
              <div className="flex items-center gap-2">
                <Bell className="w-5 h-5 text-teal-600" />
                <h2 className="font-semibold text-slate-900 text-base">Notifications</h2>
              </div>
              <div className="space-y-2 max-h-56 overflow-auto">
                {notifications.map((n) => (
                  <div
                    key={n.id}
                    className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-sm"
                  >
                    <div className="font-medium text-slate-900">{n.title}</div>
                    <div className="text-xs text-slate-600 mt-0.5">{n.message}</div>
                  </div>
                ))}
                {notifications.length === 0 && (
                  <p className="text-sm text-slate-400">No notifications yet.</p>
                )}
              </div>
            </div>
          </div>
        </section>

        {currentUser.role === 'ADMIN' && (
          <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-teal-600" />
              <h2 className="font-semibold text-slate-900 text-base">Audit Logs & Accountability</h2>
            </div>
            <div className="max-h-64 overflow-auto divide-y divide-slate-100 border border-slate-200 rounded-xl text-xs">
              {auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="px-4 py-2.5 flex items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-2">
                    <ClipboardList className="w-3.5 h-3.5 text-slate-400" />
                    <span>
                      <strong className="text-slate-900">{log.action}</strong> on {log.entity} by{' '}
                      {log.user?.name || 'System'}
                    </span>
                  </div>
                  <span className="text-slate-400 shrink-0">
                    {new Date(log.createdAt).toLocaleString()}
                  </span>
                </div>
              ))}
              {auditLogs.length === 0 && (
                <p className="p-5 text-center text-slate-400">No audit entries recorded yet.</p>
              )}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}