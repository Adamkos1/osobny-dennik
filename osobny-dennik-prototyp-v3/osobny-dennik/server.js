'use strict';
const { createServer } = require('./server/app');

const port = Number(process.env.PORT) || 3000;
const { server, origin } = createServer({ port, dbFile: process.env.DB_FILE });
server.listen(port, () => console.log(`Osobný denník beží na ${origin}`));
