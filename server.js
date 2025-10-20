const bcrypt = require('bcrypt');
const express = require('express');
const bodyParser = require('body-parser');
const { Pool } = require('pg');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const app = express();
app.use(bodyParser.json());
app.use(cors());
app.use(express.json());
app.use('/uploads', express.static('uploads'));

const pool = new Pool({
  user: 'postgres',
  host: 'localhost',
  database: 'parada_clientes',
  password: '17053108',
  port: 5432,
});

// Configuração do multer para salvar imagens em /uploads
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, 'uploads/'); // pasta onde as imagens serão salvas
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + path.extname(file.originalname)); // nome único
  }
});

const upload = multer({ storage: storage });

// Servir arquivos estáticos da pasta uploads
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));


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

// Rota de login de funcionários
app.post('/funcionario-login', async (req, res) => {
  const { codigo, senha } = req.body;
  //console.log('Recebido do frontend:', { codigo, senha });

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

// Rota para adicionar veículos
app.post('/add-veiculo', upload.single('imagem'), async (req, res) => {
  const {nome, ano, placa, km, categoria, valorDiaria} = req.body;
   const imagem = req.file.filename;

  try {
    await pool.query(
      `INSERT INTO veiculos (nome_modelo, ano, placa, km, categoria, valor_diaria, imagem_url)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [nome, ano, placa, km, categoria, valorDiaria, imagem]
    );

    res.status(201).json({ success: true, message: 'Veículo cadastrado com sucesso!' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Erro ao cadastrar veículo: ' + err.message });
  }
});

// Rota para listar veículos cadastrados
app.get('/veiculos', async (req, res) => {
  try {
    const resultado = await pool.query('SELECT * FROM veiculos ORDER BY id DESC');
    res.json(resultado.rows);
  } catch (err) {
    console.error('Erro ao buscar veículos:', err);
    res.status(500).json({ error: 'Erro ao buscar veículos' });
  }
});

app.get('/veiculos', async (req, res) => {
    const resultado = await pool.query('SELECT * FROM veiculos ORDER BY id DESC');
    console.log(resultado.rows); // veja o que está sendo retornado
    res.json(resultado.rows);
});

// Rota para salvar locação
// Rota para registrar uma nova locação
app.post('/locacao', async (req, res) => {
    try {
        const {
            veiculo_id, nome_cliente, cpf_cliente,  data_inicio, data_fim, valor_total,  nome_modelo, ano, placa,  km, categoria, valor_diaria
        } = req.body;

        // Verificação básica
        if (
            !veiculo_id || !nome_cliente || !cpf_cliente ||
            !data_inicio || !data_fim || !valor_total
        ) {
            return res.status(400).json({ success: false, message: 'Campos obrigatórios ausentes.' });
        }

        // Inserção no banco de dados
        const query = `
            INSERT INTO locacoes (
                veiculo_id, nome_cliente, cpf_cliente,  data_inicio, data_fim, valor_total,  nome_modelo, ano, placa,  km, categoria, valor_diaria
            ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
        `;

        await pool.query(query, [
            veiculo_id, nome_cliente, cpf_cliente,  data_inicio, data_fim, valor_total,  nome_modelo, ano, placa,  km, categoria, valor_diaria
        ]);

        // 2️⃣ Remove o veículo da tabela veiculos
        await pool.query('DELETE FROM veiculos WHERE id = $1', [veiculo_id]);

        // 3️⃣ Finaliza a transação
        await pool.query('COMMIT');

        res.json({ success: true, message: 'Locação registrada e veículo removido com sucesso!' });

    } catch (err) {
        await pool.query('ROLLBACK'); // desfaz tudo se houver erro
        console.error('Erro ao registrar locação:', err);
        res.status(500).json({ success: false, message: 'Erro ao registrar locação: ' + err.message });
    }
});

//GERAÇÃO DOS RELATORIOS
const PDFDocument = require('pdfkit');

app.get('/relatorio/locacoes', async (req, res) => {
    try {
        // Pega todas as locações
        const resultado = await pool.query('SELECT * FROM locacoes ORDER BY id DESC');
        const locacoes = resultado.rows;

        // Configura cabeçalho de resposta para PDF
        res.setHeader('Content-Disposition', 'attachment; filename=relatorio_locacoes.pdf');
        res.setHeader('Content-Type', 'application/pdf');

        const doc = new PDFDocument({ margin: 30, size: 'A4' });
        doc.pipe(res);

        // Título
        doc.fontSize(20).text('Relatório de Locações', { align: 'center' });
        doc.moveDown(2);

        locacoes.forEach((loc, index) => {
            doc.fontSize(12).text(`Locação #${index + 1}`);
            doc.text(`Nome Cliente: ${loc.nome_cliente}`);
            doc.text(`CPF Cliente: ${loc.cpf_cliente}`);
            doc.text(`Data Início: ${loc.data_inicio}`);
            doc.text(`Data Fim: ${loc.data_fim}`);
            doc.text(`Valor Total: R$ ${Number(loc.valor_total).toFixed(2)}`);
            doc.text(`Modelo Veículo: ${loc.nome_modelo}`);
            doc.text(`Ano: ${loc.ano}`);
            doc.text(`Placa: ${loc.placa}`);
            doc.text(`KM: ${loc.km}`);
            doc.text(`Categoria: ${loc.categoria}`);
            doc.text(`Valor Diária: R$ ${Number(loc.valor_diaria).toFixed(2)}`);
            doc.moveDown(1.5);
        });

        doc.end();

    } catch (err) {
        console.error('Erro ao gerar relatório:', err);
        res.status(500).send('Erro ao gerar relatório');
    }
});



app.listen(3000, () => console.log('Servidor rodando na porta 3000'));
