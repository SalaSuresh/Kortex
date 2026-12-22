import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import '../styles/HomeScreen.css';

export default function HomeScreen() {
  const navigate = useNavigate();

  return (
    <div className="screen-wrapper">
      <div className="home-screen fade-in">
        <h1 className="hero-message">
          Kortex is connected intelligence.
        </h1>
        <button onClick={() => navigate('/chat')} className="hero-btn">
          Chat <ArrowRight size={18} />
        </button>
      </div>
    </div>
  );
}
