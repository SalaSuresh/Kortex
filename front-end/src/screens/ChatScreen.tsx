import React, { useState, useEffect } from 'react';
import { Send, Info, Loader2 } from 'lucide-react';
import { sendChatMessage } from '../services/api';
import MarkdownRenderer from '../components/MarkdownRenderer';
import '../styles/ChatScreen.css';

export interface MessageSources {
  textChunks: string[];
  graphFacts: string[];
}

export interface Message {
  id: number;
  sender: 'user' | 'bot';
  text: string;
  sources?: MessageSources | null;
  showSources?: boolean;
}

export default function ChatScreen() {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 1,
      sender: 'bot',
      text: "Hi there! I'm Kortex. Ask me anything, and I'll do my best to help.",
      sources: null
    }
  ]);
  const [inputVal, setInputVal] = useState<string>('');
  const [isTyping, setIsTyping] = useState<boolean>(false);

  // Scroll to bottom on new message
  useEffect(() => {
    const history = document.querySelector('.chat-history');
    if (history) {
      history.scrollTop = history.scrollHeight;
    }
  }, [messages, isTyping]);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputVal.trim()) return;

    const userMessage: Message = {
      id: messages.length + 1,
      sender: 'user',
      text: inputVal
    };

    setMessages((prev) => [...prev, userMessage]);
    setInputVal('');
    setIsTyping(true);

    // Call the API service to get RAG hybrid response
    sendChatMessage(userMessage.text)
      .then((data) => {
        setMessages((prev) => [
          ...prev,
          {
            id: prev.length + 1,
            sender: 'bot',
            text: data.answer,
            sources: {
              textChunks: data.text_chunks,
              graphFacts: data.graph_facts,
            },
            showSources: false
          }
        ]);
        setIsTyping(false);
      })
      .catch((error) => {
        setMessages((prev) => [
          ...prev,
          {
            id: prev.length + 1,
            sender: 'bot',
            text: `Failed to fetch response: ${error.message}. Please ensure that the FastAPI backend server is running.`,
            sources: null
          }
        ]);
        setIsTyping(false);
      });
  };

  const toggleSources = (msgId: number) => {
    setMessages((prev) =>
      prev.map((msg) =>
        msg.id === msgId ? { ...msg, showSources: !msg.showSources } : msg
      )
    );
  };

  return (
    <div className="screen-wrapper chat-wrapper">
      <div className="chat-screen fade-in">
        <div className="chat-history">
          {messages.map((msg) => (
            <div key={msg.id} className={`chat-message ${msg.sender}`}>
              <div className="message-avatar">
                {msg.sender === 'user' ? 'U' : 'K'}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <div className="message-bubble">
                  {msg.sender === 'bot' ? (
                    <MarkdownRenderer content={msg.text} />
                  ) : (
                    msg.text
                  )}
                </div>
                {msg.sources && (
                  <>
                    <button onClick={() => toggleSources(msg.id)} className="bot-sources-btn">
                      <Info size={12} /> {msg.showSources ? 'Hide Sources' : 'View Graph & Text Context'}
                    </button>
                    {msg.showSources && (
                      <div className="sources-panel fade-in">
                        <div className="sources-title">Graph relationships (Facts)</div>
                        {msg.sources.graphFacts.map((fact, i) => (
                          <div key={i} className="source-relation">{fact}</div>
                        ))}
                        <div className="sources-title" style={{ marginTop: '0.5rem' }}>Text context (Details)</div>
                        {msg.sources.textChunks.map((chunk, i) => (
                          <div key={i} className="source-item">"{chunk}"</div>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          ))}
          {isTyping && (
            <div className="chat-message bot">
              <div className="message-avatar">K</div>
              <div className="message-bubble" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Loader2 size={16} className="animate-spin" style={{ animation: 'spin 1s linear infinite' }} />
                <span>Kortex is scanning databases...</span>
              </div>
            </div>
          )}
        </div>

        <form onSubmit={handleSend} className="chat-input-container">
          <div className="chat-input-wrapper">
            <input
              type="text"
              className="chat-input"
              placeholder="Ask anything about your documents..."
              value={inputVal}
              onChange={(e) => setInputVal(e.target.value)}
              disabled={isTyping}
            />
            <button type="submit" className="send-btn" disabled={!inputVal.trim() || isTyping}>
              <Send size={16} />
            </button>
          </div>
          <div className="chat-warning">
            Kortex may display inaccurate information. Verify critical details.
          </div>
        </form>
      </div>
      
      {/* Dynamic Keyframes Injection */}
      <style>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}
