const API_URL = 'http://localhost:5000';
let modal = null;
let editModal = null;
let currentUserId = null;
let usersData = [];

// Инициализация
document.addEventListener('DOMContentLoaded', function() {
    modal = new bootstrap.Modal(document.getElementById('userModal'));
    editModal = new bootstrap.Modal(document.getElementById('editModal'));
    loadUsers();
    loadStats();
    setupEventListeners();
});

function setupEventListeners() {
    // Форма добавления
    document.getElementById('userForm').addEventListener('submit', async function(e) {
        e.preventDefault();
        await addUser();
    });

    // Поиск с задержкой
    let searchTimeout;
    document.getElementById('searchInput').addEventListener('input', function() {
        clearTimeout(searchTimeout);
        searchTimeout = setTimeout(loadUsers, 300);
    });

    // Сортировка
    document.getElementById('sortSelect').addEventListener('change', loadUsers);

    // Только активные
    document.getElementById('activeOnly').addEventListener('change', loadUsers);
}

// Загрузка пользователей
async function loadUsers() {
    try {
        const search = document.getElementById('searchInput').value;
        const sort = document.getElementById('sortSelect').value;
        const activeOnly = document.getElementById('activeOnly').checked;

        const [sortField, order] = sort.split('_');
        
        let url = `${API_URL}/users?`;
        if (search) url += `search=${encodeURIComponent(search)}&`;
        if (sortField) url += `sort=${sortField}&order=${order}&`;
        if (activeOnly) url += `active_only=true&`;

        const response = await fetch(url);
        if (!response.ok) throw new Error('Ошибка загрузки');
        
        usersData = await response.json();
        renderUsers(usersData);
        document.getElementById('userCount').textContent = usersData.length;
    } catch (error) {
        showMessage('Ошибка при загрузке пользователей', 'danger');
        document.getElementById('usersTableBody').innerHTML = 
            '<tr><td colspan="8" class="text-center text-danger">Ошибка загрузки данных</td></tr>';
    }
}

// Загрузка статистики
async function loadStats() {
    try {
        const response = await fetch(`${API_URL}/stats`);
        if (!response.ok) throw new Error('Ошибка загрузки статистики');
        const stats = await response.json();
        
        document.getElementById('totalUsers').textContent = stats.total;
        document.getElementById('activeUsers').textContent = stats.active;
        document.getElementById('inactiveUsers').textContent = stats.inactive;
        document.getElementById('avgAge').textContent = stats.average_age + ' лет';
        
        document.getElementById('statsBadge').innerHTML = `
            <i class="bi bi-person"></i> ${stats.total} пользователей |
            <i class="bi bi-check-circle-fill text-success"></i> ${stats.active} активны
        `;
    } catch (error) {
        console.error('Ошибка загрузки статистики:', error);
    }
}

// Отображение пользователей
function renderUsers(users) {
    const tbody = document.getElementById('usersTableBody');
    
    if (users.length === 0) {
        tbody.innerHTML = `<tr><td colspan="8" class="text-center py-4">
            <i class="bi bi-inbox" style="font-size: 2rem;"></i>
            <p class="mt-2">Пользователи не найдены</p>
        </td></tr>`;
        return;
    }

    tbody.innerHTML = users.map(user => `
        <tr>
            <td><strong>${user.id}</strong></td>
            <td>
                <div class="d-flex align-items-center">
                    <div class="avatar-circle me-2">${user.name.charAt(0).toUpperCase()}</div>
                    ${escapeHtml(user.name)}
                </div>
            </td>
            <td>${escapeHtml(user.email)}</td>
            <td>${escapeHtml(user.phone)}</td>
            <td>${user.age}</td>
            <td>${escapeHtml(user.city)}</td>
            <td>
                <span class="badge ${user.is_active ? 'bg-success' : 'bg-secondary'}">
                    ${user.is_active ? 'Активен' : 'Неактивен'}
                </span>
            </td>
            <td>
                <button class="btn btn-sm btn-info me-1" onclick="viewUser(${user.id})" title="Просмотр">
                    <i class="bi bi-eye"></i>
                </button>
                <button class="btn btn-sm btn-warning me-1" onclick="openEditModal(${user.id})" title="Редактировать">
                    <i class="bi bi-pencil"></i>
                </button>
                <button class="btn btn-sm btn-danger" onclick="deleteUser(${user.id})" title="Удалить">
                    <i class="bi bi-trash"></i>
                </button>
            </td>
        </tr>
    `).join('');
}

// Просмотр пользователя
async function viewUser(id) {
    try {
        const response = await fetch(`${API_URL}/users/${id}`);
        if (!response.ok) throw new Error('Ошибка загрузки');
        const user = await response.json();
        
        currentUserId = user.id;
        document.getElementById('modalUserName').textContent = user.name;
        document.getElementById('modalId').textContent = user.id;
        document.getElementById('modalEmail').textContent = user.email;
        document.getElementById('modalPhone').textContent = user.phone;
        document.getElementById('modalAge').textContent = user.age;
        document.getElementById('modalCity').textContent = user.city;
        document.getElementById('modalCreated').textContent = user.created_at;
        
        const statusSpan = document.getElementById('modalStatus');
        statusSpan.innerHTML = `<span class="badge ${user.is_active ? 'bg-success' : 'bg-secondary'}">
            ${user.is_active ? 'Активен' : 'Неактивен'}
        </span>`;
        
        modal.show();
    } catch (error) {
        showMessage('Ошибка при загрузке пользователя', 'danger');
    }
}

// Открыть модальное окно редактирования
async function openEditModal(id) {
    try {
        const response = await fetch(`${API_URL}/users/${id}`);
        if (!response.ok) throw new Error('Ошибка загрузки');
        const user = await response.json();
        
        document.getElementById('editId').value = user.id;
        document.getElementById('editName').value = user.name;
        document.getElementById('editEmail').value = user.email;
        document.getElementById('editPhone').value = user.phone;
        document.getElementById('editAge').value = user.age;
        document.getElementById('editCity').value = user.city;
        document.getElementById('editActive').checked = user.is_active;
        
        editModal.show();
    } catch (error) {
        showMessage('Ошибка при загрузке данных', 'danger');
    }
}

// Обновить пользователя
async function updateUser() {
    const id = document.getElementById('editId').value;
    const data = {
        name: document.getElementById('editName').value.trim(),
        email: document.getElementById('editEmail').value.trim(),
        phone: document.getElementById('editPhone').value.trim(),
        age: document.getElementById('editAge').value || null,
        city: document.getElementById('editCity').value.trim(),
        is_active: document.getElementById('editActive').checked
    };

    try {
        const response = await fetch(`${API_URL}/users/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });

        const result = await response.json();
        
        if (response.ok) {
            showMessage('Пользователь обновлен!', 'success');
            editModal.hide();
            loadUsers();
            loadStats();
        } else {
            showMessage(result.error || 'Ошибка при обновлении', 'danger');
        }
    } catch (error) {
        showMessage('Ошибка соединения с сервером', 'danger');
    }
}

// Добавление пользователя
async function addUser() {
    const data = {
        name: document.getElementById('userName').value.trim(),
        email: document.getElementById('userEmail').value.trim(),
        phone: document.getElementById('userPhone').value.trim(),
        age: document.getElementById('userAge').value || null,
        city: document.getElementById('userCity').value.trim()
    };

    try {
        const response = await fetch(`${API_URL}/users`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });

        const result = await response.json();

        if (response.ok) {
            showMessage('Пользователь успешно добавлен! ✅', 'success');
            document.getElementById('userForm').reset();
            loadUsers();
            loadStats();
        } else {
            showMessage(result.error || 'Ошибка при добавлении', 'danger');
        }
    } catch (error) {
        showMessage('Ошибка соединения с сервером', 'danger');
    }
}

// Удаление пользователя
async function deleteUser(id) {
    if (!confirm('Вы уверены, что хотите удалить этого пользователя?')) return;
    
    try {
        const response = await fetch(`${API_URL}/users/${id}`, {
            method: 'DELETE'
        });

        if (response.ok) {
            showMessage('Пользователь удален', 'success');
            loadUsers();
            loadStats();
            if (modal) modal.hide();
        } else {
            showMessage('Ошибка при удалении', 'danger');
        }
    } catch (error) {
        showMessage('Ошибка соединения с сервером', 'danger');
    }
}

// Изменить статус пользователя
async function toggleUserStatus() {
    if (!currentUserId) return;
    
    try {
        const user = usersData.find(u => u.id === currentUserId);
        const response = await fetch(`${API_URL}/users/${currentUserId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ is_active: !user.is_active })
        });

        if (response.ok) {
            showMessage('Статус обновлен', 'success');
            modal.hide();
            loadUsers();
            loadStats();
        } else {
            showMessage('Ошибка при обновлении статуса', 'danger');
        }
    } catch (error) {
        showMessage('Ошибка соединения с сервером', 'danger');
    }
}

function deleteCurrentUser() {
    if (currentUserId) {
        modal.hide();
        deleteUser(currentUserId);
    }
}

// Вспомогательные функции
function showMessage(text, type = 'info') {
    const messageDiv = document.getElementById('message');
    const alertClass = `alert alert-${type} alert-dismissible fade show`;
    messageDiv.innerHTML = `
        <div class="${alertClass}" role="alert">
            ${text}
            <button type="button" class="btn-close" data-bs-dismiss="alert"></button>
        </div>
    `;
    setTimeout(() => {
        messageDiv.innerHTML = '';
    }, 5000);
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}