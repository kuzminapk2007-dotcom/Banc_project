const express = require('express');
const { Pool } = require('pg');
const bcrypt = require('bcrypt');
const cors = require('cors');

const app = express();

app.use(express.json());
app.use(cors());

// Настройка подключения к базе PostgreSQL
const pool = new Pool({
  user: 'postgres',          
  host: 'localhost',         
  database: 'bank_db',    
  password: 'postgres', // Поставь тут свой пароль от pgAdmin, если он отличается
  port: 5433, // Твой порт (5432 или 5433)
});

// Проверка подключения
pool.connect((err) => {
  if (err) {
    console.error('Ошибка подключения к базе PostgreSQL:', err.stack);
  } else {
    console.log('Успешно подключились к PostgreSQL!');
  }
});

// === 1. МАРШРУТ РЕГИСТРАЦИИ ===
app.post('/register', async (req, res) => {
  const { username, password } = req.body; 

  console.log('=== РЕГИСТРАЦИЯ НОВОГО ПОЛЬЗОВАТЕЛЯ ===');
  console.log('Логин:', username);
  console.log('Пароль в чистом виде:', password);
  console.log('=======================================\n');

  if (!username || !password) {
    return res.status(400).json({ message: 'Логин и пароль обязательны' });
  }

  try {
    const saltRounds = 10;
    const hashedPassword = await bcrypt.hash(password, saltRounds);

    const query = 'INSERT INTO users (login, password_hash) VALUES ($1, $2) RETURNING id, login';
    const result = await pool.query(query, [username, hashedPassword]);

    res.status(201).json({ message: 'Пользователь успешно создан!', user: result.rows[0] });

  } catch (err) {
    if (err.code === '23505') { 
      return res.status(400).json({ message: 'Этот логин уже зарегистрирован!' });
    }
    console.error('Ошибка при регистрации:', err);
    res.status(500).json({ message: 'Ошибка на сервере при регистрации' });
  }
});

// === 2. МАРШРУТ ВХОДА (Отдает все данные профиля из базы) ===
app.post('/login', async (req, res) => {
  const { username, password } = req.body;

  console.log('=== ПОПЫТКА ВХОДА ===');
  console.log('Логин:', username);
  console.log('Введенный пароль:', password);
  console.log('=====================\n');

  if (!username || !password) {
    return res.status(400).json({ message: 'Логин и пароль обязательны' });
  }

  try {
    const result = await pool.query('SELECT * FROM users WHERE login = $1', [username]);

    if (result.rows.length === 0) {
      return res.status(400).json({ message: 'Неверное имя пользователя или пароль' });
    }

    const user = result.rows[0];
    const isPasswordCorrect = await bcrypt.compare(password, user.password_hash);

    if (!isPasswordCorrect) {
      return res.status(400).json({ message: 'Неверное имя пользователя или пароль' });
    }

    // Отправляем все паспортные данные обратно на фронтенд
    res.json({ 
      message: 'Вход успешен', 
      user: { 
        id: user.id, 
        username: user.login,
        phone_number: user.phone_number,
        passport_series_number: user.passport_series_number,
        passport_issue_date: user.passport_issue_date,
        passport_issued_by: user.passport_issued_by
      } 
    });

  } catch (err) {
    console.error('Ошибка при авторизации:', err);
    res.status(500).json({ message: 'Ошибка на сервере при входе' });
  }
});

// === 3. МАРШРУТ СОХРАНЕНИЯ ПАСПОРТНЫХ ДАННЫХ ===
app.post('/verify', async (req, res) => {
  const { 
    username, 
    phone_number, 
    passport_series_number, 
    passport_issue_date, 
    passport_issued_by 
  } = req.body;

  console.log('=== ОБНОВЛЕНИЕ ДАННЫХ ПРОФИЛЯ ===');
  console.log('Пользователь:', username);
  console.log('Телефон:', phone_number);
  console.log('Паспорт:', passport_series_number);
  console.log('=================================\n');

  if (!username) {
    return res.status(400).json({ message: 'Имя пользователя обязательно' });
  }

  try {
    const query = `
      UPDATE users 
      SET 
        phone_number = $1, 
        passport_series_number = $2, 
        passport_issue_date = $3, 
        passport_issued_by = $4
      WHERE login = $5
      RETURNING id, login;
    `;

    const values = [
      phone_number, 
      passport_series_number, 
      passport_issue_date, 
      passport_issued_by,
      username
    ];

    const result = await pool.query(query, values);

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Пользователь не найден' });
    }

    res.json({ message: 'Данные профиля успешно сохранены в PostgreSQL!' });

  } catch (err) {
    console.error('Ошибка при обновлении профиля:', err);
    res.status(500).json({ message: 'Ошибка сервера при сохранении данных' });
  }
});

const PORT = 3000;
app.listen(PORT, () => {
  console.log(`Сервер запущен на http://localhost:${PORT}`);
});