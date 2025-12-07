const { EventEmitter } = require('events');
const { v4: uuidv4 } = require('uuid');
const Job = require('../models/Job.model');

class JobManager extends EventEmitter {
  constructor() {
    super();
    this.activeJobs = new Map();
  }

  async createJob(type, createdBy, metadata = {}) {
    const jobId = uuidv4();
    
    const job = await Job.create({
      jobId,
      type,
      status: 'pending',
      createdBy,
      metadata,
      startedAt: new Date(),
    });

    this.activeJobs.set(jobId, {
      job,
      clients: new Set(),
      emitter: new EventEmitter(),
    });

    console.log(`📦 Created job ${jobId}. Active jobs: ${this.activeJobs.size}`);
    return jobId;
  }

  async getJob(jobId) {
    return await Job.findOne({ jobId });
  }

  async updateJobProgress(jobId, current, total) {
    const percentage = total > 0 ? Math.round((current / total) * 100) : 0;
    
    const update = {
      'progress.current': current,
      'progress.total': total,
      'progress.percentage': percentage,
    };

    await Job.updateOne({ jobId }, { $set: update });

    this.broadcast(jobId, 'progress', {
      done: current,
      total,
      percent: percentage,
    });

    return percentage;
  }

  async addJobLog(jobId, level, message, data = null) {
    const logEntry = {
      timestamp: new Date(),
      level,
      message,
      data,
    };

    await Job.updateOne(
      { jobId },
      { $push: { logs: logEntry } }
    );

    this.broadcast(jobId, level, {
      text: message,
      ...(data && { data }),
    });

    // Emit to parent event emitter for server-wide logging
    this.emit('log', { jobId, level, message, data });
  }

  async completeJob(jobId, result = null) {
    await Job.updateOne(
      { jobId },
      {
        $set: {
          status: 'completed',
          result,
          completedAt: new Date(),
        },
      }
    );

    this.broadcast(jobId, 'complete', result);
    this.cleanupJob(jobId);
  }

  async failJob(jobId, error) {
    await Job.updateOne(
      { jobId },
      {
        $set: {
          status: 'failed',
          error: error.message,
          completedAt: new Date(),
        },
      }
    );

    this.broadcast(jobId, 'error', { text: error.message });
    this.cleanupJob(jobId);
  }

  async stopJob(jobId) {
    const job = this.activeJobs.get(jobId);
    if (!job) {
      throw new Error(`Job ${jobId} not found`);
    }

    await Job.updateOne(
      { jobId },
      {
        $set: {
          status: 'stopped',
          completedAt: new Date(),
        },
      }
    );

    this.broadcast(jobId, 'info', { text: 'Job stopped by user' });
    this.cleanupJob(jobId);
    return true;
  }

  broadcast(jobId, event, data) {
    const job = this.activeJobs.get(jobId);
    console.log(`📢 Broadcasting ${event} for job ${jobId}:`, data);
    if (!job) return;

    // prepare SSE payload
    let payload;
    try {
      payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    } catch (e) {
      // fallback if JSON fails
      payload = `event: ${event}\ndata: ${String(data)}\n\n`;
    }

    // write payload to each connected client response
    job.clients.forEach((client) => {
      try {
        // make sure the socket is writable
        if (client.writableEnded || client.destroyed) {
          // remove dead client
          job.clients.delete(client);
          return;
        }
        client.write(payload);
      } catch (err) {
        // ignore single client errors, remove client
        job.clients.delete(client);
      }
    });

    // also emit on the internal emitter for any internal listeners
    try {
      job.emitter.emit(event, data);
    } catch (err) {
      // ignore emitter errors
    }
  }

  addClient(jobId, res) {
    const job = this.activeJobs.get(jobId);
    console.log(`🔍 Looking for job ${jobId}. Found: ${!!job}`);
    
    if (!job) {
      // Job might be completed - check database
      Job.findOne({ jobId }).then(dbJob => {
        if (dbJob && dbJob.status === 'completed') {
          // Send final logs from database - just write to stream, no headers
          res.write(`event: info\ndata: ${JSON.stringify({ text: 'Job completed successfully' })}\n\n`);
          res.write(`event: complete\ndata: ${JSON.stringify(dbJob.result || {})}\n\n`);
          
          // Close connection after sending
          setTimeout(() => res.end(), 1000);
          return;
        } else if (dbJob && dbJob.status === 'failed') {
          // Send failure message - just write to stream
          res.write(`event: error\ndata: ${JSON.stringify({ text: dbJob.error || 'Job failed' })}\n\n`);
          setTimeout(() => res.end(), 1000);
          return;
        }
        // If not in database either, send 404 error as SSE event
        res.write(`event: error\ndata: ${JSON.stringify({ error: `Job ${jobId} not found` })}\n\n`);
        setTimeout(() => res.end(), 1000);
      }).catch(error => {
        // Send error as SSE event
        res.write(`event: error\ndata: ${JSON.stringify({ error: 'Internal server error', details: error.message })}\n\n`);
        setTimeout(() => res.end(), 1000);
      });
      return;
    }

    // Job is active - add to clients
    job.clients.add(res);
    
    // Remove headers setup - controller already did this
    // Just send initial connection message
    res.write(`event: info\ndata: ${JSON.stringify({ text: 'Connected to job logs' })}\n\n`);

    // Setup cleanup on client disconnect
    const req = res.req || { on: () => {} }; // Fallback if req not available
    req.on('close', () => {
      job.clients.delete(res);
    });
  }

  cleanupJob(jobId) {
    const job = this.activeJobs.get(jobId);
    if (job) {
      // Notify all clients to close connection
      job.clients.forEach(client => {
        try {
          client.end();
        } catch (error) {
          // Ignore errors
        }
      });

      // Remove from active jobs after a delay
      setTimeout(() => {
        this.activeJobs.delete(jobId);
        console.log(`🧹 Cleaned up job ${jobId}. Active jobs: ${this.activeJobs.size}`);
      }, 30000); // 30 seconds instead of 5
    }
  }

  getActiveJobs() {
    return Array.from(this.activeJobs.keys());
  }
}

// Singleton instance
module.exports = new JobManager();