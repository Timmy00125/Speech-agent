import { useState } from 'react';
import Chat from './components/Chat.js';
import Tasks from './components/Tasks.js';
import './App.css';

type Tab = 'chat' | 'tasks';

function App() {
  const [tab, setTab] = useState<Tab>('chat');

  return (
    <div className="app">
      <header className="app-header">
        <h1>Voice AI Agent</h1>
        <nav className="tabs">
          <button
            className={tab === 'chat' ? 'active' : ''}
            onClick={() => setTab('chat')}
          >
            Chat
          </button>
          <button
            className={tab === 'tasks' ? 'active' : ''}
            onClick={() => setTab('tasks')}
          >
            Tasks
          </button>
        </nav>
      </header>
      <main className="app-main">
        {tab === 'chat' ? <Chat /> : <Tasks />}
      </main>
    </div>
  );
}

export default App;
