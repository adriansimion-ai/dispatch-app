import { useState, useEffect } from 'react'
import DriverView from './components/DriverView'
import AdminDashboard from './components/AdminDashboard'
import LanguageSelector from './components/LanguageSelector'
import './App.css'

function App() {
  const [view, setView] = useState('login'); // 'login', 'driver', 'admin'
  const [userRole, setUserRole] = useState(null);

  useEffect(() => {
    // Check if user is logged in
    const token = localStorage.getItem('token');
    const role = localStorage.getItem('userRole');
    if (token && role) {
      setUserRole(role);
      setView(role === 'admin' ? 'admin' : 'driver');
    }
  }, []);

  function handleLogin(token, role) {
    localStorage.setItem('token', token);
    localStorage.setItem('userRole', role);
    setUserRole(role);
    setView(role === 'admin' ? 'admin' : 'driver');
  }

  function handleLogout() {
    localStorage.removeItem('token');
    localStorage.removeItem('userRole');
    setUserRole(null);
    setView('login');
  }

  // Login View
  if (view === 'login') {
    return (
      <div className="App">
        <header className="app-header">
          <h1>GoGlobal Dispatch</h1>
          <LanguageSelector />
        </header>
        <main className="app-main">
          <LoginPage onLogin={handleLogin} />
        </main>
      </div>
    );
  }

  // Driver View
  if (view === 'driver') {
    return (
      <div className="App">
        <DriverView onExit={handleLogout} />
      </div>
    );
  }

  // Admin View
  if (view === 'admin') {
    return (
      <div className="App">
        <AdminDashboard />
        <div style={{ position: 'fixed', bottom: 20, right: 20 }}>
          <button
            onClick={handleLogout}
            style={{
              padding: '8px 16px',
              background: '#e84040',
              color: '#fff',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer',
            }}
          >
            Logout
          </button>
        </div>
      </div>
    );
  }
}

function LoginPage({ onLogin }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      if (!res.ok) {
        throw new Error('Invalid credentials');
      }

      const data = await res.json();
      onLogin(data.token, data.role);
    } catch (err) {
      setError(err.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-container">
      <div className="login-box">
        <h2>GoGlobal Dispatch</h2>
        <p>Driver & Admin Portal</p>

        <form onSubmit={handleSubmit}>
          <div className="form-field">
            <label htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="your@email.com"
              required
            />
          </div>

          <div className="form-field">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="••••••••"
              required
            />
          </div>

          {error && <div className="form-error">{error}</div>}

          <button type="submit" disabled={loading} className="btn btn-primary btn-block">
            {loading ? 'Logging in...' : 'Login'}
          </button>
        </form>

        <div className="login-demo">
          <p>Demo Credentials:</p>
          <p>Admin: admin@dispatch.app / password</p>
          <p>Driver: driver@dispatch.app / password</p>
        </div>
      </div>
    </div>
  );
}

export default App
