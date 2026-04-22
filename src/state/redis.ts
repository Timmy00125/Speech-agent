import { Redis } from 'ioredis';
import { IStateManager, SessionData, Task } from '../types/index.js';
import { config } from '../config/index.js';

export class RedisStateManager implements IStateManager {
  private redis: Redis;
  private readonly SESSION_PREFIX = 'session:';
  private readonly TASK_PREFIX = 'task:';
  private readonly USER_TASKS_PREFIX = 'user_tasks:';
  private readonly DEFAULT_TTL = 3600; // 1 hour

  constructor() {
    this.redis = new Redis(config.redisUrl, {
      retryStrategy: (times: number) => {
        const delay = Math.min(times * 50, 2000);
        return delay;
      },
      maxRetriesPerRequest: 3,
    });

    this.redis.on('error', (err: Error) => {
      console.error('Redis connection error:', err);
    });

    this.redis.on('connect', () => {
      console.log('Connected to Redis');
    });
  }

  async getSession(sessionId: string): Promise<SessionData | null> {
    const key = `${this.SESSION_PREFIX}${sessionId}`;
    const data = await this.redis.get(key);
    if (!data) return null;
    return JSON.parse(data) as SessionData;
  }

  async setSession(sessionId: string, data: SessionData, ttl: number = this.DEFAULT_TTL): Promise<void> {
    const key = `${this.SESSION_PREFIX}${sessionId}`;
    await this.redis.setex(key, ttl, JSON.stringify(data));
  }

  async deleteSession(sessionId: string): Promise<void> {
    const key = `${this.SESSION_PREFIX}${sessionId}`;
    await this.redis.del(key);
  }

  async getTask(taskId: string): Promise<Task | null> {
    const key = `${this.TASK_PREFIX}${taskId}`;
    const data = await this.redis.get(key);
    if (!data) return null;
    return JSON.parse(data) as Task;
  }

  async setTask(task: Task): Promise<void> {
    const key = `${this.TASK_PREFIX}${task.id}`;
    await this.redis.setex(key, 86400, JSON.stringify(task)); // 24 hour TTL for tasks
    
    // Also add to user's task list
    if (task.userId) {
      const userTasksKey = `${this.USER_TASKS_PREFIX}${task.userId}`;
      await this.redis.sadd(userTasksKey, task.id);
      await this.redis.expire(userTasksKey, 86400);
    }
  }

  async getUserTasks(userId: string): Promise<Task[]> {
    const userTasksKey = `${this.USER_TASKS_PREFIX}${userId}`;
    const taskIds = await this.redis.smembers(userTasksKey);
    
    if (!taskIds.length) return [];
    
    const pipeline = this.redis.pipeline();
    taskIds.forEach((id: string) => {
      pipeline.get(`${this.TASK_PREFIX}${id}`);
    });
    
    const results = await pipeline.exec();
    const tasks: Task[] = [];
    
    if (results) {
      for (const result of results) {
        if (result[1]) {
          tasks.push(JSON.parse(result[1] as string) as Task);
        }
      }
    }
    
    return tasks.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  async disconnect(): Promise<void> {
    await this.redis.quit();
  }
}
