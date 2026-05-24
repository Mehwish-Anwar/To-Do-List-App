import os
import sqlite3
from flask import Flask, request, jsonify

app = Flask(__name__, static_url_path='', static_folder='.')
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATABASE = os.path.join(BASE_DIR, 'todo.db')


def get_db():
    conn = sqlite3.connect(DATABASE)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS tasks (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            description TEXT,
            priority TEXT DEFAULT 'Medium',
            category TEXT DEFAULT 'Work',
            due_date TEXT,
            status TEXT DEFAULT 'Not Started'
        )
    ''')

    # Prepopulate with demo tasks if table is empty
    cursor.execute('SELECT COUNT(*) FROM tasks')
    if cursor.fetchone()[0] == 0:
        cursor.executemany('''
            INSERT INTO tasks (title, description, priority, category, due_date, status)
            VALUES (?, ?, ?, ?, ?, ?)
        ''', [
            ("Attend Nischal's Birthday Party",
             "Buy gifts on the way and pick up cake from the bakery. (6 PM | Fresh Elements)", "Moderate", "Personal",
             "2026-06-20", "Not Started"),
            ("Landing Page Design for TravelDays",
             "Get the work done by EOD and discuss with client before leaving. (4 PM | Meeting Room)", "Moderate",
             "Work", "2026-06-20", "In Progress"),
            ("Presentation on Final Product",
             "Make sure everything is functioning and all the necessities are properly met.", "Moderate", "Work",
             "2026-06-19", "In Progress"),
            ("Walk the dog", "Take the dog to the park and bring treats as well.", "Low", "Personal", "2026-06-18",
             "Completed"),
            ("Conduct meeting", "Meet with the client and finalize requirements.", "High", "Work", "2026-06-18",
             "Completed")
        ])
        print("Database initialized successfully with demo tasks.")

    conn.commit()
    conn.close()


# Initialize Database
init_db()


@app.route('/')
def index():
    return app.send_static_file('index.html')


# API Endpoints
@app.route('/api/tasks', methods=['GET'])
def get_tasks():
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute('SELECT * FROM tasks ORDER BY id DESC')
    rows = cursor.fetchall()
    conn.close()

    tasks = []
    for row in rows:
        tasks.append({
            'id': row['id'],
            'title': row['title'],
            'description': row['description'],
            'priority': row['priority'],
            'category': row['category'],
            'dueDate': row['due_date'],
            'status': row['status']
        })
    return jsonify(tasks)


@app.route('/api/tasks', methods=['POST'])
def add_task():
    data = request.get_json()
    if not data or 'title' not in data:
        return jsonify({'error': 'Title is required'}), 400

    title = data.get('title')
    description = data.get('description', '')
    priority = data.get('priority', 'Medium')
    category = data.get('category', 'Work')
    due_date = data.get('dueDate', '')
    status = data.get('status', 'Not Started')

    conn = get_db()
    cursor = conn.cursor()
    cursor.execute('''
        INSERT INTO tasks (title, description, priority, category, due_date, status)
        VALUES (?, ?, ?, ?, ?, ?)
    ''', (title, description, priority, category, due_date, status))
    conn.commit()
    task_id = cursor.lastrowid
    conn.close()

    return jsonify({
        'id': task_id,
        'title': title,
        'description': description,
        'priority': priority,
        'category': category,
        'dueDate': due_date,
        'status': status
    }), 201


@app.route('/api/tasks/<int:task_id>', methods=['PUT'])
def update_task(task_id):
    data = request.get_json()
    if not data:
        return jsonify({'error': 'No fields to update'}), 400

    # Get editable fields
    title = data.get('title')
    description = data.get('description')
    priority = data.get('priority')
    category = data.get('category')
    due_date = data.get('dueDate')
    status = data.get('status')

    conn = get_db()
    cursor = conn.cursor()

    # Check if task exists
    cursor.execute('SELECT * FROM tasks WHERE id = ?', (task_id,))
    task = cursor.fetchone()
    if not task:
        conn.close()
        return jsonify({'error': 'Task not found'}), 404

    # Build dynamic update query
    updates = []
    params = []

    if title is not None:
        updates.append('title = ?')
        params.append(title)
    if description is not None:
        updates.append('description = ?')
        params.append(description)
    if priority is not None:
        updates.append('priority = ?')
        params.append(priority)
    if category is not None:
        updates.append('category = ?')
        params.append(category)
    if due_date is not None:
        updates.append('due_date = ?')
        params.append(due_date)
    if status is not None:
        updates.append('status = ?')
        params.append(status)

    if not updates:
        conn.close()
        return jsonify({'error': 'No updates specified'}), 400

    params.append(task_id)
    query = f"UPDATE tasks SET {', '.join(updates)} WHERE id = ?"

    cursor.execute(query, tuple(params))
    conn.commit()

    # Fetch updated task
    cursor.execute('SELECT * FROM tasks WHERE id = ?', (task_id,))
    updated_row = cursor.fetchone()
    conn.close()

    return jsonify({
        'id': updated_row['id'],
        'title': updated_row['title'],
        'description': updated_row['description'],
        'priority': updated_row['priority'],
        'category': updated_row['category'],
        'dueDate': updated_row['due_date'],
        'status': updated_row['status']
    })


@app.route('/api/tasks/<int:task_id>', methods=['DELETE'])
def delete_task(task_id):
    conn = get_db()
    cursor = conn.cursor()

    # Check if task exists
    cursor.execute('SELECT * FROM tasks WHERE id = ?', (task_id,))
    if not cursor.fetchone():
        conn.close()
        return jsonify({'error': 'Task not found'}), 404

    cursor.execute('DELETE FROM tasks WHERE id = ?', (task_id,))
    conn.commit()
    conn.close()

    return jsonify({'success': True, 'message': 'Task deleted successfully'})


if __name__ == '__main__':
    app.run(debug=True, port=5000)