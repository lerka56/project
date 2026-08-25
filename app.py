from flask import Flask, request, jsonify, render_template
from flask_sqlalchemy import SQLAlchemy
from flask_cors import CORS
from datetime import datetime
import re
import os

app = Flask(__name__)
CORS(app)

# Настройка базы данных
app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///users.db'
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
db = SQLAlchemy(app)

# Модель пользователя (расширенная)
class User(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(100), nullable=False)
    email = db.Column(db.String(100), nullable=False, unique=True)
    phone = db.Column(db.String(20), nullable=True)
    age = db.Column(db.Integer, nullable=True)
    city = db.Column(db.String(100), nullable=True)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    is_active = db.Column(db.Boolean, default=True)

    def to_dict(self):
        return {
            'id': self.id,
            'name': self.name,
            'email': self.email,
            'phone': self.phone or 'Не указан',
            'age': self.age or 'Не указан',
            'city': self.city or 'Не указан',
            'created_at': self.created_at.strftime('%d.%m.%Y %H:%M') if self.created_at else 'Не указано',
            'is_active': self.is_active
        }

# Функция для обновления структуры БД
def upgrade_database():
    """Обновляет структуру БД, добавляя новые колонки если их нет"""
    with app.app_context():
        # Проверяем существующие колонки
        inspector = db.inspect(db.engine)
        columns = [col['name'] for col in inspector.get_columns('user')]
        
        # Добавляем недостающие колонки
        with db.engine.connect() as conn:
            if 'phone' not in columns:
                conn.execute(db.text('ALTER TABLE user ADD COLUMN phone VARCHAR(20)'))
                print("✅ Добавлена колонка phone")
            if 'age' not in columns:
                conn.execute(db.text('ALTER TABLE user ADD COLUMN age INTEGER'))
                print("✅ Добавлена колонка age")
            if 'city' not in columns:
                conn.execute(db.text('ALTER TABLE user ADD COLUMN city VARCHAR(100)'))
                print("✅ Добавлена колонка city")
            if 'created_at' not in columns:
                conn.execute(db.text('ALTER TABLE user ADD COLUMN created_at DATETIME'))
                print("✅ Добавлена колонка created_at")
            if 'is_active' not in columns:
                conn.execute(db.text('ALTER TABLE user ADD COLUMN is_active BOOLEAN DEFAULT 1'))
                print("✅ Добавлена колонка is_active")
            conn.commit()

# Инициализация БД
def init_database():
    db.create_all()
    
    # Обновляем структуру существующей БД
    try:
        upgrade_database()
    except Exception as e:
        print(f"⚠️ Ошибка при обновлении БД: {e}")
        print("ℹ️ Возможно, БД уже обновлена или повреждена. Создаю новую...")
        # Если ошибка, просто создаем таблицы заново
        db.create_all()
    
    # Добавляем тестовые данные, если их нет
    if User.query.count() == 0:
        test_users = [
            User(name='Иван Петров', email='ivan@example.com', 
                 phone='+79001234567', age=28, city='Москва'),
            User(name='Мария Сидорова', email='maria@example.com',
                 phone='+79007654321', age=25, city='Санкт-Петербург'),
            User(name='Алексей Смирнов', email='alex@example.com',
                 phone='+79009876543', age=32, city='Казань'),
            User(name='Елена Козлова', email='elena@example.com',
                 phone='+79005432109', age=29, city='Новосибирск'),
            User(name='Дмитрий Иванов', email='dmitry@example.com',
                 phone='+79001112233', age=35, city='Екатеринбург')
        ]
        db.session.add_all(test_users)
        db.session.commit()
        print("✅ Тестовые пользователи добавлены")
    else:
        print(f"✅ В БД уже есть {User.query.count()} пользователей")

# Функция валидации
def validate_email(email):
    pattern = r'^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$'
    return re.match(pattern, email) is not None

def validate_phone(phone):
    if not phone:
        return True
    pattern = r'^\+?[0-9]{10,15}$'
    return re.match(pattern, phone.replace(' ', '').replace('-', '')) is not None

# Создаем и обновляем БД при запуске
with app.app_context():
    init_database()

# API Эндпоинты
@app.route('/')
def index():
    return render_template('index.html')

@app.route('/users', methods=['GET'])
def get_users():
    # Поддержка фильтрации и поиска
    search = request.args.get('search', '')
    sort_by = request.args.get('sort', 'id')
    order = request.args.get('order', 'asc')
    active_only = request.args.get('active_only', 'false').lower() == 'true'
    
    query = User.query
    
    if search:
        query = query.filter(
            db.or_(
                User.name.contains(search),
                User.email.contains(search),
                User.city.contains(search)
            )
        )
    
    if active_only:
        query = query.filter_by(is_active=True)
    
    # Сортировка
    if sort_by in ['id', 'name', 'email', 'age', 'city', 'created_at']:
        column = getattr(User, sort_by)
        query = query.order_by(column.asc() if order == 'asc' else column.desc())
    
    users = query.all()
    return jsonify([user.to_dict() for user in users])

@app.route('/users/<int:user_id>', methods=['GET'])
def get_user(user_id):
    user = User.query.get(user_id)
    if user is None:
        return jsonify({'error': 'Пользователь не найден'}), 404
    return jsonify(user.to_dict())

@app.route('/users', methods=['POST'])
def create_user():
    data = request.get_json()
    
    # Валидация обязательных полей
    required = ['name', 'email']
    for field in required:
        if field not in data or not data[field].strip():
            return jsonify({'error': f'Поле {field} обязательно'}), 400
    
    # Валидация email
    if not validate_email(data['email']):
        return jsonify({'error': 'Некорректный email'}), 400
    
    # Проверка уникальности email
    if User.query.filter_by(email=data['email']).first():
        return jsonify({'error': 'Пользователь с таким email уже существует'}), 400
    
    # Валидация телефона (если указан)
    if data.get('phone') and not validate_phone(data['phone']):
        return jsonify({'error': 'Некорректный номер телефона'}), 400
    
    # Валидация возраста
    if data.get('age'):
        try:
            age = int(data['age'])
            if age < 0 or age > 150:
                return jsonify({'error': 'Возраст должен быть от 0 до 150'}), 400
        except ValueError:
            return jsonify({'error': 'Возраст должен быть числом'}), 400
    
    new_user = User(
        name=data['name'].strip(),
        email=data['email'].strip(),
        phone=data.get('phone', '').strip(),
        age=data.get('age'),
        city=data.get('city', '').strip(),
        is_active=data.get('is_active', True)
    )
    
    db.session.add(new_user)
    db.session.commit()
    
    return jsonify(new_user.to_dict()), 201

@app.route('/users/<int:user_id>', methods=['PUT'])
def update_user(user_id):
    user = User.query.get(user_id)
    if user is None:
        return jsonify({'error': 'Пользователь не найден'}), 404
    
    data = request.get_json()
    
    # Валидация email если обновляется
    if 'email' in data:
        if not validate_email(data['email']):
            return jsonify({'error': 'Некорректный email'}), 400
        existing = User.query.filter_by(email=data['email']).first()
        if existing and existing.id != user_id:
            return jsonify({'error': 'Email уже используется'}), 400
        user.email = data['email']
    
    # Обновление полей
    if 'name' in data:
        user.name = data['name'].strip()
    if 'phone' in data and data['phone']:
        if not validate_phone(data['phone']):
            return jsonify({'error': 'Некорректный номер телефона'}), 400
        user.phone = data['phone'].strip()
    if 'age' in data:
        try:
            user.age = int(data['age']) if data['age'] else None
        except ValueError:
            return jsonify({'error': 'Возраст должен быть числом'}), 400
    if 'city' in data:
        user.city = data['city'].strip()
    if 'is_active' in data:
        user.is_active = bool(data['is_active'])
    
    db.session.commit()
    return jsonify(user.to_dict())

@app.route('/users/<int:user_id>', methods=['DELETE'])
def delete_user(user_id):
    user = User.query.get(user_id)
    if user is None:
        return jsonify({'error': 'Пользователь не найден'}), 404
    
    db.session.delete(user)
    db.session.commit()
    return jsonify({'message': 'Пользователь удален'}), 200

@app.route('/stats', methods=['GET'])
def get_stats():
    total = User.query.count()
    active = User.query.filter_by(is_active=True).count()
    cities = db.session.query(User.city, db.func.count(User.id)).group_by(User.city).all()
    avg_age = db.session.query(db.func.avg(User.age)).filter(User.age.isnot(None)).scalar()
    
    return jsonify({
        'total': total,
        'active': active,
        'inactive': total - active,
        'cities': [{'city': c[0] or 'Не указан', 'count': c[1]} for c in cities],
        'average_age': round(avg_age, 1) if avg_age else 0
    })

if __name__ == '__main__':
    print("\n" + "="*50)
    print("🚀 Сервер запущен!")
    print("🌐 Адрес: http://localhost:5000")
    print("📊 База данных: users.db")
    print("="*50 + "\n")
    app.run(debug=True, port=5000)