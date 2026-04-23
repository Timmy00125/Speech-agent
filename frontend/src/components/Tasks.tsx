import { useState, useEffect, useCallback } from 'react';
import { api } from '../api/client.js';
import type { Task } from '../api/client.js';

export default function Tasks() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newType, setNewType] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [creating, setCreating] = useState(false);

  const fetchTasks = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.listTasks();
      setTasks(res.tasks);
    } catch (err: any) {
      setError(err.message || 'Failed to load tasks');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTasks();
  }, [fetchTasks]);

  const handleCreate = async () => {
    if (!newType.trim() || !newDesc.trim()) return;
    setCreating(true);
    try {
      await api.createTask(newType.trim(), newDesc.trim());
      setNewType('');
      setNewDesc('');
      await fetchTasks();
    } catch (err: any) {
      setError(err.message || 'Failed to create task');
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Cancel this task?')) return;
    try {
      await api.deleteTask(id);
      await fetchTasks();
    } catch (err: any) {
      setError(err.message || 'Failed to cancel task');
    }
  };

  const statusColor = (status: Task['status']) => {
    switch (status) {
      case 'completed':
        return 'status-completed';
      case 'failed':
        return 'status-failed';
      case 'running':
        return 'status-running';
      case 'awaiting_input':
        return 'status-awaiting';
      default:
        return 'status-pending';
    }
  };

  return (
    <div className="tasks-container">
      <div className="tasks-header">
        <h2>Tasks</h2>
        <button className="btn-secondary" onClick={fetchTasks} disabled={loading}>
          Refresh
        </button>
      </div>

      {error && <div className="error-banner">{error}</div>}

      <div className="new-task">
        <input
          type="text"
          placeholder="Task type (e.g. email, reminder)"
          value={newType}
          onChange={(e) => setNewType(e.target.value)}
        />
        <input
          type="text"
          placeholder="Description"
          value={newDesc}
          onChange={(e) => setNewDesc(e.target.value)}
        />
        <button
          className="btn-primary"
          onClick={handleCreate}
          disabled={creating || !newType.trim() || !newDesc.trim()}
        >
          Create
        </button>
      </div>

      {loading && tasks.length === 0 ? (
        <div className="empty-state">Loading tasks...</div>
      ) : tasks.length === 0 ? (
        <div className="empty-state">No tasks yet.</div>
      ) : (
        <ul className="task-list">
          {tasks.map((t) => (
            <li key={t.id} className="task-item">
              <div className="task-info">
                <div className="task-title">
                  <span className={`status-badge ${statusColor(t.status)}`}>
                    {t.status}
                  </span>
                  <strong>{t.type}</strong>
                </div>
                <p className="task-desc">{t.description}</p>
                {t.result && <p className="task-result">Result: {t.result}</p>}
                {t.error && <p className="task-error">Error: {t.error}</p>}
                <span className="task-meta">
                  {new Date(t.createdAt).toLocaleString()}
                </span>
              </div>
              <button
                className="btn-danger"
                onClick={() => handleDelete(t.id)}
              >
                Cancel
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
