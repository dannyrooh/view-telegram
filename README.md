# view-telegram

Aplicacao web para listar, baixar e assistir videos de canais do Telegram diretamente no navegador.

Construido com **Flask** + **Telethon** + **SQLite**, o projeto se conecta a um canal do Telegram, lista todos os videos disponíveis, permite o download e reprodução via streaming no browser.

![Preview](image.png)

## Funcionalidades

- Autenticacao via Telegram (com suporte a 2FA)
- Listagem de videos de um canal do Telegram
- Download de videos com acompanhamento de progresso
- Reprodução de videos diretamente no navegador
- Controle de videos assistidos
- Banco de dados local SQLite para persistencia

## Estrutura do Projeto

```
├── app.py                 # Servidor Flask (rotas e API)
├── telegram_client.py     # Cliente Telegram (conexao, autenticacao, download)
├── database.py            # Operacoes com banco SQLite
├── templates/
│   └── index.html         # Interface web
├── static/
│   ├── app.js             # JavaScript do frontend
│   └── style.css          # Estilos
├── downloads/             # Pasta dos videos baixados
├── .env                   # Variaveis de ambiente (configuracao)
└── requirements.txt       # Dependencias Python
```

## Pre-requisitos

- Python 3.10+
- Conta no Telegram
- Credenciais da API do Telegram (obter em [https://my.telegram.org](https://my.telegram.org))

## Configuracao

### 1. Clonar o repositorio

```bash
git clone https://github.com/dannyrooh/view-telegram.git
cd view-telegram
```

### 2. Criar ambiente virtual e instalar dependencias

```bash
python -m venv venv
source venv/bin/activate  # Linux/Mac
venv\Scripts\activate     # Windows
pip install -r requirements.txt
```

### 3. Configurar variaveis de ambiente

Crie um arquivo `.env` na raiz do projeto com as seguintes variaveis:

```env
API_ID=12345678
API_HASH=abcdef1234567890abcdef1234567890
CANAL=-1001234567890
PHONE=+5511999999999
DOWNLOAD_PATH=./downloads
```

| Variavel        | Descricao                                                                 |
|-----------------|---------------------------------------------------------------------------|
| `API_ID`        | ID da API do Telegram (obter em [my.telegram.org](https://my.telegram.org)) |
| `API_HASH`      | Hash da API do Telegram                                                   |
| `CANAL`         | ID do canal do Telegram (numero negativo, incluindo o prefixo `-100`)     |
| `PHONE`         | Numero de telefone associado a conta do Telegram (com codigo do pais)     |
| `DOWNLOAD_PATH` | Pasta onde os videos serao salvos (padrao: `./downloads`)                 |

#### Exemplo - 1ª Temporada de Kurulus Osman

```env
API_ID=35588595
API_HASH=cf11383d7a15d3105a624609d9646f99
CANAL=-1001588653005
PHONE=+5541985064084
DOWNLOAD_PATH=./downloads
```

### 4. Executar a aplicacao

```bash
python app.py
```

Acesse no navegador: [http://localhost:5000](http://localhost:5000)

### 5. Autenticacao

Na primeira execucao, o Telegram enviara um codigo de verificacao para o seu celular. Insira o codigo na interface web. Caso tenha verificacao em duas etapas (2FA), sera solicitada a senha.

## API Endpoints

| Metodo | Rota                                  | Descricao                          |
|--------|---------------------------------------|------------------------------------|
| GET    | `/`                                   | Interface web                      |
| GET    | `/api/auth/status`                    | Verifica status da autenticacao    |
| POST   | `/api/auth/login`                     | Envia codigo/senha de autenticacao |
| GET    | `/api/videos`                         | Lista todos os videos              |
| GET    | `/api/videos/fetch`                   | Busca videos do canal do Telegram  |
| POST   | `/api/videos/<id>/download`           | Inicia download de um video        |
| GET    | `/api/downloads/progress`             | Progresso dos downloads            |
| POST   | `/api/videos/<id>/watch`              | Marca/desmarca video como assistido|
| GET    | `/api/videos/<id>/serve`              | Streaming do video                 |

## Tecnologias

- **Flask** - Servidor web
- **Telethon** - Cliente Telegram (MTProto)
- **SQLite** - Banco de dados local
- **python-dotenv** - Gerenciamento de variaveis de ambiente
