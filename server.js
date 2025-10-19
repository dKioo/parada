const bcrypt = require('bcrypt');
const express = require('express');
const bodyParser = require('body-parser');
const { Pool } = require('pg');
const cors = require('cors');

const app = express();
app.use(bodyParser.json());
app.use(cors());
app.use(express.json());

const pool = new Pool({
  user: 'postgres',
  host: 'localhost',
  database: 'parada_clientes',
  password: '17053108',
  port: 5432,
});

// Rota de cadastro com criptografia
app.post('/cadastro', async (req, res) => {
  const { nome, email, senha } = req.body;

  console.log("Recebido do frontend:", { nome, email, senha }); 

  try {
    const senhaCriptografada = await bcrypt.hash(senha, 10);

    console.log("Senha criptografada:", senhaCriptografada); 

    await pool.query(
      'INSERT INTO clientes (nome, email, senha) VALUES ($1, $2, $3)',
      [nome, email, senhaCriptografada]
    );

    res.status(201).send('Cliente cadastrado com sucesso!');
  } catch (err) {
    res.status(400).send('Erro ao cadastrar cliente: ' + err.message);
  }
});

// Rota de login com comparação da senha criptografada
app.post('/login', async (req, res) => {
  const { email, senha } = req.body;
  try {
    const result = await pool.query(
      'SELECT * FROM clientes WHERE email = $1',
      [email]
    );

    if (result.rows.length === 0) {
      return res.send({ success: false });
    }

    const cliente = result.rows[0];
    const senhaValida = await bcrypt.compare(senha, cliente.senha);

    if (senhaValida) {
      res.send({ success: true });
    } else {
      res.send({ success: false });
    }
  } catch (err) {
    res.status(400).send('Erro ao fazer login: ' + err.message);
  }
});

app.listen(3000, () => console.log('Servidor rodando na porta 3000'));

// Rota de login de funcionários
app.post('/funcionario-login', async (req, res) => {
  const { codigo, senha } = req.body;
  console.log('Recebido do frontend:', { codigo, senha });

  try {
    const result = await pool.query(
      'SELECT * FROM funcionarios WHERE codigo_identificacao = $1',
      [codigo]
    );

    if (result.rows.length === 0) {
      return res.json({ success: false, message: 'Código não encontrado' });
    }

    const funcionario = result.rows[0];
    const senhaValida = await bcrypt.compare(senha, funcionario.senha);

    if (senhaValida) {
      res.json({ success: true, message: 'Login autorizado' });
    } else {
      res.json({ success: false, message: 'Senha incorreta' });
    }
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: err.message });
  }
});