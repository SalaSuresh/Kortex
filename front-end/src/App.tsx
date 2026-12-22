import React, { useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { checkBackendHealth } from './services/api';
import Header from './components/Header';
import HomeScreen from './screens/HomeScreen';
import ChatScreen from './screens/ChatScreen';
import TrainingScreen from './screens/TrainingScreen';
import './App.css';

export default function App() {
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    const saved = localStorage.getItem('kortex_dark_mode');
    return saved ? JSON.parse(saved) : true; // Default to dark mode
  });

  const [backendOnline, setBackendOnline] = useState<string>('checking');

  // Monitor backend connection health using API service
  useEffect(() => {
    const checkHealth = () => {
      checkBackendHealth()
        .then((data) => {
          setBackendOnline(data.status === 'online' ? 'online' : 'offline');
        })
        .catch(() => {
          setBackendOnline('offline');
        });
    };

    checkHealth();
    const interval = setInterval(checkHealth, 5000); // Polling every 5s
    return () => clearInterval(interval);
  }, []);

  // Sync Dark/Light theme class with body
  useEffect(() => {
    if (darkMode) {
      document.body.classList.add('dark-mode');
    } else {
      document.body.classList.remove('dark-mode');
    }
    localStorage.setItem('kortex_dark_mode', JSON.stringify(darkMode));
  }, [darkMode]);

  const toggleTheme = () => setDarkMode(!darkMode);

  return (
    <Router>
      <div className="app-container">
        <Header darkMode={darkMode} toggleTheme={toggleTheme} backendOnline={backendOnline} />
        <main style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
          <Routes>
            <Route path="/" element={<HomeScreen />} />
            <Route path="/chat" element={<ChatScreen />} />
            <Route path="/traindata" element={<TrainingScreen />} />
          </Routes>
        </main>
      </div>
    </Router>
  );
}
