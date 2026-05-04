# TB PAM Backend

## Requirements

- **Node.js**: 22.17.0 or higher
- npm or yarn package manager

## Installation

1. Clone the repository:
```bash
git clone <repository-url>
cd tb-pam-backend-2
```

2. Install dependencies:
```bash
npm install
```

3. Configure environment variables:
```bash
cp .env.example .env
# Edit .env with your settings
```

## Usage

### Start the server
```bash
npm start
```

### Development mode
```bash
npm run dev
```

### Run tests
```bash
npm test
```

## Configuration

Set the following environment variables in your `.env` file:
- `PORT` - Server port (default: 3000)
- `NODE_ENV` - Environment (development/production)
- `DATABASE_URL` - Database connection string
- Add other required variables as needed

## API Documentation

Refer to the API docs at `/docs` after starting the server.

## Troubleshooting

Ensure Node.js 22.17.0 is installed:
```bash
node --version
```

## License

See LICENSE file for details.