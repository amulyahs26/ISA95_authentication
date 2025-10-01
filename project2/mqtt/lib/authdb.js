// Utility to fetch userId for an order from authDB.orders (ERP DB)
const { MongoClient } = require("mongodb");

const AUTH_DB_URL = "mongodb://localhost:27017";
const AUTH_DB_NAME = "authDB";
const ORDERS_COLLECTION = "orders";

async function getUserIdForOrder(orderId) {
  const client = new MongoClient(AUTH_DB_URL);
  try {
    await client.connect();
    const db = client.db(AUTH_DB_NAME);
    const orders = db.collection(ORDERS_COLLECTION);
    // Try both ProductionScheduleID and OrderID for compatibility
    const orderDoc = await orders.findOne({
      $or: [
        { ProductionScheduleID: orderId },
        { OrderID: orderId }
      ]
    });
    return orderDoc && orderDoc.userId ? orderDoc.userId : null;
  } catch (err) {
    console.error("[MES] Failed to fetch userId from authDB.orders:", err);
    return null;
  } finally {
    await client.close();
  }
}

module.exports = { getUserIdForOrder };