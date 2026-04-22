import express, { Router, Request, Response } from 'express';
import { stateManager } from '../flows/agent.js';
import { TaskSchema } from '../types/index.js';
import { v4 as uuidv4 } from 'uuid';

const router: Router = express.Router();

/**
 * GET /api/tasks
 * List all tasks for the authenticated user.
 */
router.get('/', async (req: Request, res: Response) => {
  try {
    const userId = req.headers['x-user-id'] as string || 'anonymous';
    const tasks = await stateManager.getUserTasks(userId);
    res.json({ tasks });
  } catch (error) {
    console.error('List tasks error:', error);
    res.status(500).json({ error: 'Failed to retrieve tasks' });
  }
});

/**
 * GET /api/tasks/:taskId
 * Get details of a specific task.
 */
router.get('/:taskId', async (req: Request, res: Response) => {
  try {
    const taskId = req.params.taskId as string;
    const task = await stateManager.getTask(taskId);

    if (!task) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }

    res.json(task);
  } catch (error) {
    console.error('Get task error:', error);
    res.status(500).json({ error: 'Failed to retrieve task' });
  }
});

/**
 * POST /api/tasks
 * Create a new task (can be used for async task scheduling).
 */
router.post('/', async (req: Request, res: Response) => {
  try {
    const userId = req.headers['x-user-id'] as string || 'anonymous';
    const { type, description } = req.body;

    if (!type || !description) {
      res.status(400).json({ error: 'Task type and description are required' });
      return;
    }

    const task = {
      id: uuidv4(),
      userId,
      status: 'pending' as const,
      type,
      description,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await stateManager.setTask(task);
    res.status(201).json(task);
  } catch (error) {
    console.error('Create task error:', error);
    res.status(500).json({ error: 'Failed to create task' });
  }
});

/**
 * PATCH /api/tasks/:taskId
 * Update task status or result.
 */
router.patch('/:taskId', async (req: Request, res: Response) => {
  try {
    const taskId = req.params.taskId as string;
    const existingTask = await stateManager.getTask(taskId);

    if (!existingTask) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }

    const updatedTask = {
      ...existingTask,
      ...req.body,
      updatedAt: new Date().toISOString(),
    };

    await stateManager.setTask(updatedTask);
    res.json(updatedTask);
  } catch (error) {
    console.error('Update task error:', error);
    res.status(500).json({ error: 'Failed to update task' });
  }
});

/**
 * DELETE /api/tasks/:taskId
 * Cancel/delete a task.
 */
router.delete('/:taskId', async (req: Request, res: Response) => {
  try {
    const taskId = req.params.taskId as string;
    // In Redis implementation, we just let it expire or mark as cancelled
    const existingTask = await stateManager.getTask(taskId);
    
    if (!existingTask) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }

    const cancelledTask = {
      ...existingTask,
      status: 'failed' as const,
      error: 'Cancelled by user',
      updatedAt: new Date().toISOString(),
    };

    await stateManager.setTask(cancelledTask);
    res.json({ message: 'Task cancelled successfully' });
  } catch (error) {
    console.error('Cancel task error:', error);
    res.status(500).json({ error: 'Failed to cancel task' });
  }
});

export default router;
