const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');

const TodoList = require('../models/TodoList');
const Task = require('../models/Task');

// get user's lists and tasks
router.get('/', auth, async (req, res) => {
    try {
        const lists = await TodoList.find({ owner: req.user.userId }).lean();
        const tasks = await Task.find({ createdBy: req.user.userId }).lean();
        // return as { lists: [...], tasks: [...] }
        res.json({ lists, tasks });
    } catch (err) {
        res.status(500).json({ message: 'Server error' });
    }
});

// create new list
router.post('/list', auth, async (req, res) => {
    try {
        const { name } = req.body;
        const list = new TodoList({ name, owner: req.user.userId });
        await list.save();
        res.json(list);
    } catch (err) { res.status(500).json({ message: 'Server error' }); }
});

// delete list (cascade tasks)
router.delete('/list/:id', auth, async (req, res) => {
    try {
        const id = req.params.id;
        await Task.deleteMany({ listId: id, createdBy: req.user.userId });
        await TodoList.deleteOne({ _id: id, owner: req.user.userId });
        res.json({ success: true });
    } catch (err) { res.status(500).json({ message: 'Server error' }); }
});

// add task to a list
router.post('/task', auth, async (req, res) => {
    try {
        const { title, description, dueDate, priority, listId } = req.body;
        if (!title || !listId) return res.status(400).json({ message: 'title and listId required' });

        // compute max order in list
        const max = await Task.find({ listId }).sort({ order: -1 }).limit(1);
        const nextOrder = (max.length ? max[0].order + 1 : 0);

        const task = new Task({
            title, description, dueDate: dueDate ? new Date(dueDate) : null,
            priority: priority || 'Medium',
            order: nextOrder,
            listId,
            createdBy: req.user.userId
        });
        await task.save();
        res.json(task);
    } catch (err) { console.error(err); res.status(500).json({ message: 'Server error' }); }
});

// update task fields (title/desc/due/priority)
router.put('/task/:id', auth, async (req, res) => {
    try {
        const updates = req.body;
        const task = await Task.findOneAndUpdate({ _id: req.params.id, createdBy: req.user.userId }, updates, { new: true });
        if (!task) return res.status(404).json({ message: 'Not found' });
        res.json(task);
    } catch (err) { res.status(500).json({ message: 'Server error' }); }
});

// reorder and/or move task between lists
// The client should send an array of { taskId, listId, order } for changed tasks
router.post('/reorder', auth, async (req, res) => {
    try {
        const { updates } = req.body; // array
        if (!Array.isArray(updates)) return res.status(400).json({ message: 'updates must be array' });

        const bulk = updates.map(u => ({
            updateOne: {
                filter: { _id: u.taskId, createdBy: req.user.userId },
                update: { $set: { listId: u.listId, order: u.order } }
            }
        }));
        if (bulk.length) {
            await Task.bulkWrite(bulk);
        }
        res.json({ success: true });
    } catch (err) { console.error(err); res.status(500).json({ message: 'Server error' }); }
});

// delete task
router.delete('/task/:id', auth, async (req, res) => {
    try {
        await Task.deleteOne({ _id: req.params.id, createdBy: req.user.userId });
        res.json({ success: true });
    } catch (err) { res.status(500).json({ message: 'Server error' }); }
});

module.exports = router;
