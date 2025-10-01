const mqtt = require("mqtt");
const express = require("express");
const cors = require("cors");
const { MongoClient } = require("mongodb");

// ===== Express Setup =====
const app = express();
const PORT = 5000;
app.use(cors({ origin: "http://localhost:3000" }));
app.use(express.json());

// ===== MQTT Setup =====

const client = mqtt.connect("mqtt://localhost:1883");

// ===== MongoDB Setup =====
const mongoUrl = "mongodb://localhost:27017";
const dbName = "ERP_DB";
let mongoCollection;

MongoClient.connect(mongoUrl)
  .then((client) => {
    console.log("✅ Connected to MongoDB");
    mongoCollection = client.db(dbName).collection("orders");
  })
  .catch(console.error);

// ===== In-memory storage =====
let orders = [];
const mesReportsBuffer = {}; // { orderId: { reports: [...], combined: {} } }

// ===== MQTT Handlers =====
client.on("connect", () => {
  console.log("ERP connected to MQTT broker");
  client.subscribe("mes/report"); // MES -> ERP receives only combined reports
});

client.on("message", async (topic, message) => {
  if (topic !== "mes/report") return;

  const data = JSON.parse(message.toString());
  const { OrderID, Produced, Defective, MESStatus, EquipmentUsed } = data;

  if (!OrderID) return;

  if (!mesReportsBuffer[OrderID]) mesReportsBuffer[OrderID] = { combined: null };

  // Only accept reports marked as "Accepted"
  if (MESStatus && MESStatus.toLowerCase() === "accepted") {
    const combined = {
      ProductionScheduleID: OrderID,
      Status: "Completed",
      Quantity: {
        Produced: Produced || 0,
        Defective: Defective || 0,
        Unit: "units",
      },
      EquipmentUsed: Array.isArray(EquipmentUsed) ? EquipmentUsed : (EquipmentUsed ? [EquipmentUsed] : []),
      timestamp: new Date().toISOString(),
      type: "combined_report",
    };

    mesReportsBuffer[OrderID].combined = combined;

    // Store combined report in MongoDB
    if (mongoCollection) {
      await mongoCollection.updateOne(
        { ProductionScheduleID: OrderID, type: "combined_report" },
        { $set: combined },
        { upsert: true }
      );
    }

    // Publish updated combined report back to MQTT (optional for frontend)
    client.publish("erp/combined_report", JSON.stringify(combined));
  } else {
    // If no accepted report, remove combined report
    mesReportsBuffer[OrderID].combined = null;
    if (mongoCollection) {
      await mongoCollection.deleteOne({ ProductionScheduleID: OrderID, type: "combined_report" });
    }
  }

  console.log(`MES combined report processed for OrderID=${OrderID}`);
});

// ===== API Endpoints =====

// POST /order -> Save order and publish to MES
app.post("/order", async (req, res) => {
  const order = { ...req.body, timestamp: new Date().toISOString() };
  orders.push(order);

  try {
    if (mongoCollection) {
      await mongoCollection.replaceOne({ _id: "latest" }, { ...order, _id: "latest" }, { upsert: true });
    }

    // Publish to MES
    client.publish("mes/order", JSON.stringify(order));

    res.json({ success: true, message: "Order sent to MES", order });
  } catch (err) {
    console.error("❌ Error saving order:", err);
    res.status(500).json({ error: "Failed to save order" });
  }
});

// GET /mes-reports -> Return only combined MES reports
app.get("/mes-reports", async (req, res) => {
  try {
    let combinedReports = [];
    if (mongoCollection) {
      combinedReports = await mongoCollection.find({ type: "combined_report" }).sort({ timestamp: -1 }).toArray();
    }
    res.json(combinedReports);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch MES reports" });
  }
});

// GET /mes-reports/latest -> Return latest combined report
app.get("/mes-reports/latest", async (req, res) => {
  try {
    let latestCombined = null;
    if (mongoCollection) {
      const result = await mongoCollection
        .find({ type: "combined_report" })
        .sort({ timestamp: -1 })
        .limit(1)
        .toArray();
      latestCombined = result[0] || null;
    }
    res.json(latestCombined);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch latest combined report" });
  }
});

// GET /orders -> Return all ERP orders
app.get("/orders", (req, res) => res.json(orders));

// ===== Start Server =====
app.listen(PORT, () => console.log(`ERP API running at http://localhost:${PORT}`));
