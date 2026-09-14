const express = require('express');
const thirdPartyRoutes = express.Router();
const { getPrimaryDatabase } = require('../config/ha_config');
thirdPartyRoutes.use(express.json());

// Create a new third-party URL
thirdPartyRoutes.post('/', async (req, res) => {
  try {
    const { name, url } = req.body;

    // Validate request data (name and URL are required)
    if (!name || !url) {
      return res.status(400).json({ error: 'Name and URL are required' });
    }

    // Check if the name already exists in the database
    const pool = await getPrimaryDatabase();
    const checkNameQuery = 'SELECT * FROM third_party_urls WHERE name = $1';
    const checkResult = await pool.query(checkNameQuery, [name]);

    if (checkResult.rows.length > 0) {
      return res.status(400).json({ error: 'Name must be unique' });
    }

    // Insert the new third-party URL into the database
    const insertQuery = 'INSERT INTO third_party_urls (name, url) VALUES ($1, $2) RETURNING *';
    const result = await pool.query(insertQuery, [name, url]);

    // Return the newly created third-party URL
    return res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('Error creating third-party URL:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// Get all third-party URLs
thirdPartyRoutes.get('/', async (req, res) => {
  try {
    const pool = await getPrimaryDatabase();
    const result = await pool.query(
      'SELECT * FROM third_party_urls ORDER BY created_at DESC'
    );
    return res.status(200).json(result.rows);
  } catch (error) {
    console.error('Error querying third-party URLs:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// Get a specific third-party URL by ID
thirdPartyRoutes.get('/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const pool = await getPrimaryDatabase();
    const result = await pool.query('SELECT * FROM third_party_urls WHERE id = $1', [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'URL not found' });
    }

    return res.status(200).json(result.rows[0]);
  } catch (error) {
    console.error('Error querying third-party URL by ID:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// Update an existing third-party URL by ID
thirdPartyRoutes.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { name, url } = req.body;

  // Validate request data
  if (!name || !url) {
    return res.status(400).json({ error: 'Name and URL are required' });
  }

  try {
    const pool = await getPrimaryDatabase();
    
    // Check if the name already exists in the database
    const checkNameQuery = 'SELECT * FROM third_party_urls WHERE name = $1 AND id != $2';
    const checkResult = await pool.query(checkNameQuery, [name, id]);

    if (checkResult.rows.length > 0) {
      return res.status(400).json({ error: 'Name must be unique' });
    }

    // Update the existing third-party URL
    const updateQuery = 'UPDATE third_party_urls SET name = $1, url = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $3 RETURNING *';
    const result = await pool.query(updateQuery, [name, url, id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'URL not found' });
    }

    return res.status(200).json(result.rows[0]);
  } catch (error) {
    console.error('Error updating third-party URL:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// Delete a specific third-party URL by ID
thirdPartyRoutes.delete('/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const pool = await getPrimaryDatabase();
    
    // Delete the third-party URL
    const deleteQuery = 'DELETE FROM third_party_urls WHERE id = $1 RETURNING *';
    const result = await pool.query(deleteQuery, [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'URL not found' });
    }

    return res.status(200).json({ message: 'URL deleted successfully' });
  } catch (error) {
    console.error('Error deleting third-party URL:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = thirdPartyRoutes;
