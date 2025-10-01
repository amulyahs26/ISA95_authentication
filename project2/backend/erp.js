// ERP backend API for order ID generation and order storage
const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');

// In-memory store for generated order IDs (for uniqueness in this session)
const generatedOrderIds = new Set();

function generateUniqueOrderId() {
  let id;
  do {
    // Example: ORD-<timestamp>-<random 4 digits>
    id = `ORD-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;
  } while (generatedOrderIds.has(id));
  generatedOrderIds.add(id);
  return id;
}

// Order schema
const orderSchema = new mongoose.Schema({
  ProductionScheduleID: { type: String, required: true, unique: true },
  userId: { type: String, required: true },
  Product: {
    MaterialID: String,
    Description: String,
  },
  Quantity: {
    Requested: Number,
    Unit: String,
  },
  timestamp: { type: Date, default: Date.now },
  Status: { type: String, default: 'Sent to MES' },
});

const Order = mongoose.model('Order', orderSchema);

// Middleware to authenticate user from JWT in cookie/header
const jwt = require('jsonwebtoken');
const JWT_SECRET =
  "b2e4f9a57d8f459adcb8a15fb88f03b9a431cdf15453c8f90a427f48f66079c25c7c87024aa623d3f85c3c8d927b6b9aee843fa10f3b417c7dc01fb18c0b6a90";

function authenticateToken(req, res, next) {
  let token = req.cookies?.token;
  if (!token && req.headers["authorization"]) {
    const authHeader = req.headers["authorization"];
    token = authHeader && authHeader.split(" ")[1];
  }
  if (!token) return res.sendStatus(401);
  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.sendStatus(403);
    req.user = user;
    next();
  });
}

// API endpoint to get a new unique order ID
router.get('/order-id', authenticateToken, (req, res) => {
  const orderId = generateUniqueOrderId();
  res.json({ orderId });
});

// API endpoint to create a new order (user-specific)
const mqtt = require('mqtt');
const mqttClient = mqtt.connect('mqtt://localhost:1883');
router.post('/order', authenticateToken, async (req, res) => {
  try {
    const { ProductionScheduleID, Product, Quantity, timestamp } = req.body;
    const userId = req.user.userId;
    if (!ProductionScheduleID || !Product || !Quantity) {
      return res.status(400).json({ success: false, message: 'Missing fields' });
    }
    const order = new Order({
      ProductionScheduleID,
      userId,
      Product,
      Quantity,
      timestamp: timestamp ? new Date(timestamp) : new Date(),
      Status: 'Sent to MES',
    });

    await order.save();

    // Forward order to MES API (http://localhost:4000/order)
    try {
      await fetch('http://localhost:4000/order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ProductionScheduleID,
          Product,
          Quantity,
          timestamp: timestamp ? new Date(timestamp).toISOString() : new Date().toISOString(),
        }),
      });
    } catch (err) {
      // Log but do not block ERP order creation
      console.error('Failed to forward order to MES:', err);
    }

    // Publish order to MQTT topic 'mes/order'
    try {
      const mqttOrder = {
        ProductionScheduleID,
        Product,
        Quantity,
        timestamp: timestamp ? new Date(timestamp).toISOString() : new Date().toISOString(),
      };
      mqttClient.publish('mes/order', JSON.stringify(mqttOrder));
    } catch (err) {
      console.error('Failed to publish order to MQTT:', err.message);
    }

    res.json({ success: true, order });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ success: false, message: 'Order ID already exists' });
    }
    res.status(500).json({ success: false, message: 'Server error', error: err.message });
  }
});

// API endpoint to get all orders for the logged-in user
router.get('/orders', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.userId;
    const orders = await Order.find({ userId }).sort({ timestamp: -1 }).limit(10);
    res.json({ success: true, orders });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error', error: err.message });
  }
});

module.exports = router;
