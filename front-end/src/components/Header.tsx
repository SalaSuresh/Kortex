import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Sun, Moon, Database, Wifi, WifiOff, MessageSquare } from 'lucide-react';
import '../styles/Header.css';

export interface HeaderProps {
  darkMode: boolean;
  toggleTheme: () => void;
  backendOnline: string;
}

export default function Header({ darkMode, toggleTheme, backendOnline }: HeaderProps) {
  const location = useLocation();
  const showUploadIcon = location.pathname !== '/traindata';

  return (
    <header className="app-header">
      <Link to="/" className="header-title-link">
        <div className="header-title">
          <span>Kortex</span>
        </div>
      </Link>
      
      <div className="header-controls">
        {/* Backend health status icon */}
        <div 
          className="status-indicator"
          title={
            backendOnline === 'online' 
              ? 'Backend Server Connected' 
              : backendOnline === 'offline' 
                ? 'Backend Server Offline' 
                : 'Checking Connection...'
          }
        >
          {backendOnline === 'online' ? (
            <Wifi size={16} className="status-icon online" />
          ) : (
            <WifiOff size={16} className="status-icon offline" />
          )}
        </div>

        {showUploadIcon ? (
          <Link to="/traindata" className="control-btn" title="Training Database">
            <Database size={16} />
          </Link>
        ) : (
          <Link to="/chat" className="control-btn" title="Chat Interface">
            <MessageSquare size={16} />
          </Link>
        )}
        <button className="control-btn" onClick={toggleTheme} title="Toggle Mode">
          {darkMode ? <Sun size={16} /> : <Moon size={16} />}
        </button>
      </div>
    </header>
  );
}
