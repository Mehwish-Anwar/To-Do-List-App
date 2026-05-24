// ==========================================================================
// PROFESSIONAL TO-DO DASHBOARD - ES6 CLIENT CONTROLLER
// ==========================================================================

document.addEventListener('DOMContentLoaded', () => {
    // API Base URL (Relative paths because Flask serves static files)
    const API_URL = '/api/tasks';

    // State Variables
    let tasks = [];
    let currentFilter = 'all'; // 'all', 'vital', 'my-tasks', 'work', 'personal'
    let searchQuery = '';

    // DOM Element Mappings
    const todoFeed = document.getElementById('todo-feed');
    const completedFeed = document.getElementById('completed-feed');
    const todoCountLabel = document.getElementById('todo-count');
    const completedCountLabel = document.getElementById('completed-count');

    // Chart Progress Rings & Labels
    const ringCompleted = document.getElementById('ring-completed');
    const ringProgress = document.getElementById('ring-progress');
    const ringStarted = document.getElementById('ring-started');
    const valCompleted = document.getElementById('val-completed');
    const valProgress = document.getElementById('val-progress');
    const valStarted = document.getElementById('val-started');

    // Headers & Navigation
    const liveDayLabel = document.getElementById('live-day');
    const liveDateLabel = document.getElementById('live-date');
    const searchInput = document.getElementById('task-search');
    const navItems = document.querySelectorAll('.nav-item');

    // Modal Details
    const taskModal = document.getElementById('task-modal');
    const taskForm = document.getElementById('task-form');
    const modalTitle = document.getElementById('modal-title');
    const triggerAddModal = document.getElementById('trigger-add-modal');
    const closeModalBtn = document.getElementById('close-modal-btn');
    const btnCancel = document.getElementById('btn-cancel');

    // Modal Form Fields
    const taskIdField = document.getElementById('task-id');
    const formTitleField = document.getElementById('form-title');
    const formDescField = document.getElementById('form-desc');
    const formPriorityField = document.getElementById('form-priority');
    const formCategoryField = document.getElementById('form-category');
    const formDateField = document.getElementById('form-date');
    const formStatusField = document.getElementById('form-status');

    // Floating Context Action Menu
    const contextMenu = document.getElementById('task-context-menu');
    let activeContextMenuTaskId = null;

    // SVG Circle Circumference (r = 32, C = 2 * PI * r = 201.06)
    const CIRCUMFERENCE = 201.06;

    // ==========================================================================
    // 1. INITIALIZATION & LIVE CLOCK
    // ==========================================================================
    function init() {
        // Set dynamic date in header
        updateHeaderDate();
        
        // Fetch tasks from API on boot
        fetchTasks();

        // Setup Event Listeners
        setupEventListeners();
    }

    function updateHeaderDate() {
        const today = new Date();
        const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
        
        liveDayLabel.textContent = weekdays[today.getDay()];
        
        const day = String(today.getDate()).padStart(2, '0');
        const month = String(today.getMonth() + 1).padStart(2, '0');
        const year = today.getFullYear();
        liveDateLabel.textContent = `${day}/${month}/${year}`;
    }

    // ==========================================================================
    // 2. BACKEND API CRUD INTEGREGATION (AJAX Fetch)
    // ==========================================================================
    async function fetchTasks() {
        try {
            const response = await fetch(API_URL);
            if (!response.ok) throw new Error('Failed to load tasks from server.');
            tasks = await response.json();
            
            // Re-render display feeds & statistics
            renderDashboard();
        } catch (error) {
            console.error('Error fetching tasks:', error);
            showNotification('Error loading tasks from server.', 'error');
        }
    }

    async function saveTask(taskData) {
        try {
            const isEdit = !!taskData.id;
            const url = isEdit ? `${API_URL}/${taskData.id}` : API_URL;
            const method = isEdit ? 'PUT' : 'POST';

            const response = await fetch(url, {
                method: method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(taskData)
            });

            if (!response.ok) throw new Error('Failed to save task.');
            
            closeTaskModal();
            fetchTasks(); // Reload state
            showNotification(`Task successfully ${isEdit ? 'updated' : 'created'}!`, 'success');
        } catch (error) {
            console.error('Error saving task:', error);
            showNotification('Could not save task to database.', 'error');
        }
    }

    async function toggleTaskStatus(taskId, currentStatus) {
        const nextStatus = currentStatus === 'Completed' ? 'Not Started' : 'Completed';
        try {
            const response = await fetch(`${API_URL}/${taskId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ status: nextStatus })
            });

            if (!response.ok) throw new Error('Failed to toggle status.');
            fetchTasks();
            showNotification(`Task status changed to ${nextStatus}`, 'success');
        } catch (error) {
            console.error('Error toggling status:', error);
            showNotification('Could not update task status.', 'error');
        }
    }

    async function deleteTask(taskId) {
        if (!confirm('Are you sure you want to delete this task?')) return;
        try {
            const response = await fetch(`${API_URL}/${taskId}`, {
                method: 'DELETE'
            });

            if (!response.ok) throw new Error('Failed to delete task.');
            fetchTasks();
            showNotification('Task deleted successfully.', 'success');
        } catch (error) {
            console.error('Error deleting task:', error);
            showNotification('Could not remove task.', 'error');
        }
    }

    // ==========================================================================
    // 3. CORE RENDERING ENGINE (Dashboard Components)
    // ==========================================================================
    function renderDashboard() {
        // 1. Apply category filtering and search criteria
        const filteredTasks = tasks.filter(task => {
            // Text Search Filtering
            const matchesSearch = searchQuery === '' || 
                task.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                (task.description && task.description.toLowerCase().includes(searchQuery.toLowerCase()));

            if (!matchesSearch) return false;

            // Sidebar Filter Categories
            if (currentFilter === 'all') return true;
            if (currentFilter === 'vital') return task.priority === 'High' || task.category === 'Vital';
            if (currentFilter === 'my-tasks') return task.status !== 'Completed'; // Active Tasks
            if (currentFilter === 'work') return task.category === 'Work';
            if (currentFilter === 'personal') return task.category === 'Personal';

            return true;
        });

        // 2. Distribute tasks into feeds
        const activeTasks = filteredTasks.filter(t => t.status !== 'Completed');
        const completedTasks = filteredTasks.filter(t => t.status === 'Completed');

        // Render Active Feed
        renderFeedList(todoFeed, activeTasks, 'Active Feed empty. Enjoy your day!');
        todoCountLabel.textContent = activeTasks.length;

        // Render Completed Feed
        renderFeedList(completedFeed, completedTasks, 'No completed tasks yet.');
        completedCountLabel.textContent = completedTasks.length;

        // 3. Refresh interactive SVG percentage gauges
        updateAnalytics();
    }

    function renderFeedList(container, feedTasks, emptyMessage) {
        container.innerHTML = '';
        
        if (feedTasks.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                        <polyline points="14 2 14 8 20 8"></polyline>
                    </svg>
                    <p>${emptyMessage}</p>
                </div>
            `;
            return;
        }

        feedTasks.forEach(task => {
            const card = document.createElement('div');
            card.className = `task-card ${task.status === 'Completed' ? 'task-completed' : ''}`;
            card.dataset.id = task.id;

            // Formatted Date Badge
            let dateBadgeHtml = '';
            if (task.dueDate) {
                const dateObj = new Date(task.dueDate);
                const formatOptions = { day: 'numeric', month: 'short', year: 'numeric' };
                const formattedDate = dateObj.toLocaleDateString('en-US', formatOptions);
                dateBadgeHtml = `
                    <div class="task-date-box">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                            <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                            <line x1="16" y1="2" x2="16" y2="6"></line>
                            <line x1="8" y1="2" x2="8" y2="6"></line>
                            <line x1="3" y1="10" x2="21" y2="10"></line>
                        </svg>
                        <span>${formattedDate}</span>
                    </div>
                `;
            }

            card.innerHTML = `
                <div class="task-card-header">
                    <div class="task-card-main">
                        <div class="status-toggle" title="Toggle Status">
                            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4">
                                <polyline points="20 6 9 17 4 12"></polyline>
                            </svg>
                        </div>
                        <div class="task-card-details">
                            <h4 class="task-title">${escapeHtml(task.title)}</h4>
                            ${task.description ? `<p class="task-desc">${escapeHtml(task.description)}</p>` : ''}
                        </div>
                    </div>
                    <button class="btn-card-menu" title="Actions">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                            <circle cx="12" cy="12" r="1"></circle>
                            <circle cx="12" cy="5" r="1"></circle>
                            <circle cx="12" cy="19" r="1"></circle>
                        </svg>
                    </button>
                </div>
                <div class="task-card-footer">
                    <div class="footer-tags">
                        <span class="chip chip-priority priority-${task.priority}">${task.priority} Priority</span>
                        <span class="chip chip-status status-${task.status.replace(' ', '-')}">${task.status}</span>
                        <span class="chip" style="background-color: #f1f5f9; color: var(--navy-deep);">${task.category}</span>
                    </div>
                    ${dateBadgeHtml}
                </div>
            `;

            // Card status checkbox trigger
            card.querySelector('.status-toggle').addEventListener('click', (e) => {
                e.stopPropagation();
                toggleTaskStatus(task.id, task.status);
            });

            // Card three-dot settings dropdown trigger
            card.querySelector('.btn-card-menu').addEventListener('click', (e) => {
                e.stopPropagation();
                showContextMenu(e, task);
            });

            container.appendChild(card);
        });
    }

    // ==========================================================================
    // 4. CIRCULAR SVG STATS PROGRESS GAUGE ENGINE
    // ==========================================================================
    function updateAnalytics() {
        const total = tasks.length;
        
        if (total === 0) {
            setRingProgress(ringCompleted, valCompleted, 0);
            setRingProgress(ringProgress, valProgress, 0);
            setRingProgress(ringStarted, valStarted, 0);
            return;
        }

        const completedCount = tasks.filter(t => t.status === 'Completed').length;
        const progressCount = tasks.filter(t => t.status === 'In Progress').length;
        const startedCount = tasks.filter(t => t.status === 'Not Started').length;

        const percentCompleted = Math.round((completedCount / total) * 100);
        const percentProgress = Math.round((progressCount / total) * 100);
        const percentStarted = Math.round((startedCount / total) * 100);

        setRingProgress(ringCompleted, valCompleted, percentCompleted);
        setRingProgress(ringProgress, valProgress, percentProgress);
        setRingProgress(ringStarted, valStarted, percentStarted);
    }

    function setRingProgress(ringElement, labelElement, percentage) {
        // Dash Offset Formula: C - (percent / 100) * C
        const offset = CIRCUMFERENCE - (percentage / 100) * CIRCUMFERENCE;
        ringElement.style.strokeDashoffset = offset;
        labelElement.textContent = `${percentage}%`;
    }

    // ==========================================================================
    // 5. DIALOG MODAL CONTROLLER (Create / Edit Form)
    // ==========================================================================
    function openTaskModal(task = null) {
        taskModal.classList.remove('hidden');
        document.body.style.overflow = 'hidden';

        if (task) {
            // Edit Mode - prefill fields
            modalTitle.textContent = 'Edit Task Details';
            taskIdField.value = task.id;
            formTitleField.value = task.title;
            formDescField.value = task.description || '';
            formPriorityField.value = task.priority;
            formCategoryField.value = task.category;
            formDateField.value = task.dueDate || '';
            formStatusField.value = task.status;
        } else {
            // Creation Mode - clear form
            modalTitle.textContent = 'Create New Task';
            taskIdField.value = '';
            taskForm.reset();
            // Default current date
            const today = new Date().toISOString().split('T')[0];
            formDateField.value = today;
            formPriorityField.value = 'Moderate';
            formCategoryField.value = 'Work';
            formStatusField.value = 'Not Started';
        }
        formTitleField.focus();
    }

    function closeTaskModal() {
        taskModal.classList.add('hidden');
        document.body.style.overflow = '';
        taskForm.reset();
    }

    // ==========================================================================
    // 6. FLOAT DROP-DOWN ACTION TRIGGER
    // ==========================================================================
    function showContextMenu(event, task) {
        activeContextMenuTaskId = task.id;
        
        // Match placement positioning elements
        const buttonRect = event.currentTarget.getBoundingClientRect();
        contextMenu.style.top = `${buttonRect.bottom + window.scrollY + 6}px`;
        contextMenu.style.left = `${buttonRect.right - 150 + window.scrollX}px`;
        
        contextMenu.classList.remove('hidden');

        // Global blur click checks to auto-hide dropdown
        document.addEventListener('mousedown', hideContextMenuOuterClick);
    }

    function hideContextMenu() {
        contextMenu.classList.add('hidden');
        document.removeEventListener('mousedown', hideContextMenuOuterClick);
    }

    function hideContextMenuOuterClick(e) {
        if (!contextMenu.contains(e.target) && !e.target.closest('.btn-card-menu')) {
            hideContextMenu();
        }
    }

    // ==========================================================================
    // 7. EVENT DELEGATION BINDINGS
    // ==========================================================================
    function setupEventListeners() {
        // Modal Open Triggers
        triggerAddModal.addEventListener('click', () => openTaskModal());
        closeModalBtn.addEventListener('click', closeTaskModal);
        btnCancel.addEventListener('click', closeTaskModal);

        // Submit Action
        taskForm.addEventListener('submit', (e) => {
            e.preventDefault();

            const taskData = {
                title: formTitleField.value.trim(),
                description: formDescField.value.trim(),
                priority: formPriorityField.value,
                category: formCategoryField.value,
                dueDate: formDateField.value,
                status: formStatusField.value
            };

            // Inject Task ID if present (Edit Mode)
            if (taskIdField.value) {
                taskData.id = parseInt(taskIdField.value, 10);
            }

            saveTask(taskData);
        });

        // Context Menu Click Triggers
        contextMenu.querySelector('.edit-task-btn').addEventListener('click', () => {
            const task = tasks.find(t => t.id === activeContextMenuTaskId);
            hideContextMenu();
            if (task) openTaskModal(task);
        });

        contextMenu.querySelector('.delete-task-btn').addEventListener('click', () => {
            const idToDelete = activeContextMenuTaskId;
            hideContextMenu();
            deleteTask(idToDelete);
        });

        // Dynamic Text Filtering (Live Search)
        searchInput.addEventListener('input', (e) => {
            searchQuery = e.target.value;
            renderDashboard();
        });

        // Sidebar navigation Quick-Filters click
        navItems.forEach(item => {
            item.addEventListener('click', (e) => {
                e.preventDefault();
                navItems.forEach(i => i.classList.remove('active'));
                item.classList.add('active');

                currentFilter = item.dataset.filter;
                renderDashboard();
            });
        });

        // Hide overlay click modal
        taskModal.addEventListener('click', (e) => {
            if (e.target === taskModal) closeTaskModal();
        });
    }

    // ==========================================================================
    // 8. HELPERS & ALERTS
    // ==========================================================================
    function escapeHtml(text) {
        if (!text) return '';
        const map = {
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#039;'
        };
        return String(text).replace(/[&<>"']/g, (m) => map[m]);
    }

    // Soft feedback notifications popup
    function showNotification(message, type = 'success') {
        const notif = document.createElement('div');
        notif.className = `feedback-toast toast-${type}`;
        notif.textContent = message;
        
        // CSS Style Injecting dynamically for non-blocking elegant warnings
        Object.assign(notif.style, {
            position: 'fixed',
            bottom: '24px',
            right: '24px',
            padding: '12px 24px',
            borderRadius: '8px',
            color: 'white',
            fontWeight: '600',
            fontSize: '14px',
            boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1)',
            zIndex: '2000',
            transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
            transform: 'translateY(100px)',
            opacity: '0',
            backgroundColor: type === 'success' ? '#10B981' : '#EF4444'
        });

        document.body.appendChild(notif);
        
        // Animate Slide In
        setTimeout(() => {
            notif.style.transform = 'translateY(0)';
            notif.style.opacity = '1';
        }, 10);

        // Animate Fade Out after 3 seconds
        setTimeout(() => {
            notif.style.transform = 'translateY(20px)';
            notif.style.opacity = '0';
            setTimeout(() => notif.remove(), 300);
        }, 3000);
    }

    // Launch Dashboard
    init();
});
