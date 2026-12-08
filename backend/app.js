const express = require('express');
const cors = require('cors');
const swaggerUi = require('swagger-ui-express');
const openapi = require('./docs/openapi');

const app = express();

// Enable CORS for all routes
app.use(cors());
app.use(express.json());

app.get('/api-docs.json', (req, res) => res.json(openapi));
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(openapi, {
    swaggerOptions: { validatorUrl: null },
    customSiteTitle: 'Guys of eFootball API',
}));

app.get('/', (req, res) => {
    res.json({
        success: true,
        message: 'Welcome to the backend API!'
    })
});

app.use('/api/tournament', require('./routes/tournament'));
app.use('/api/user', require('./routes/user'));

module.exports = app;
