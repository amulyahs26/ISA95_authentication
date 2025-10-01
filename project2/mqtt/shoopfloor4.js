// ===== Dependencies =====
const express = require("express");
const bodyParser = require("body-parser");
const mqtt = require("mqtt");
const axios = require("axios");
const cors = require("cors");
const { MongoClient } = require("mongodb");

// ===== Express App Setup =====
const PORT = 5104;
const app = express();
app.use(bodyParser.json());
app.use(cors());

// Store the latest MES acceptance message
let lastMesAcceptedMessage = null;

// Endpoint to receive MES acceptance notification
app.post("/mes-accepted", (req, res) => {
  const { orderId, message, status } = req.body;
  if (message) {
    lastMesAcceptedMessage = message;
  } else if (status === 'rejected' || status === 'Rejected') {
    lastMesAcceptedMessage = `Order ${orderId} is rejected by MES`;
  } else {
    lastMesAcceptedMessage = `Order ${orderId} is accepted by MES`;
  }
  console.log(`[MES-ACCEPTED] ${lastMesAcceptedMessage}`);
  res.json({ success: true });
});

// Endpoint to get the latest MES acceptance message (for UI polling)
app.get("/mes-accepted", (req, res) => {
  res.json({ message: lastMesAcceptedMessage });
});

// Start the Express server
app.listen(PORT, () => {
  console.log(`${shopfloorId} Express API listening on port ${PORT}`);
});

// ===== Shopfloor Config =====
const shopfloorId = "shopfloor4";
const HEARTBEAT_INTERVAL = 2000; // 2 seconds
const BACKEND_HEARTBEAT_URL = "http://localhost:4001/heartbeat"; // MES heartbeat backend

// ===== MongoDB Setup =====
const mongoUrl = "mongodb://localhost:27017";
const dbName = "shopfloors";
const clientMongo = new MongoClient(mongoUrl);

let weeklyCapacity = 0;
let remainingCapacity = 0;
let commentsLog = []; // store comments received locally

function getShopfloorCollection(shopfloorId) {
  return clientMongo.db(dbName).collection(shopfloorId);
}

// ===== Connect MongoDB and Restore Capacities =====
async function connectMongo() {
  try {
    await clientMongo.connect();
    console.log("✅ Connected to MongoDB");

    const collection = getShopfloorCollection(shopfloorId);

    // Get last capacity record
    const lastCapacity = await collection.find({ type: "capacity" })
      .sort({ timestamp: -1 })
      .limit(1)
      .toArray();
    weeklyCapacity = lastCapacity.length > 0 ? lastCapacity[0].weeklyCapacity : 0;

    // Get last report to restore remaining capacity
    const lastReport = await collection.find({ type: "report" })
      .sort({ timestamp: -1 })
      .limit(1)
      .toArray();

    if (lastReport.length > 0) {
      remainingCapacity = lastReport[0].Remaining;
    } else if (lastCapacity.length > 0) {
      remainingCapacity = lastCapacity[0].remainingCapacity ?? weeklyCapacity;
    } else {
      remainingCapacity = weeklyCapacity;
    }

    console.log(`${shopfloorId} restored capacity from DB: weekly=${weeklyCapacity}, remaining=${remainingCapacity}`);
  } catch (err) {
    console.error("❌ MongoDB connection failed:", err);
  }
}
connectMongo();

// ===== MQTT setup =====
const client = mqtt.connect("mqtt://localhost:1883");

client.on("connect", () => {
  console.log(`${shopfloorId} connected to MQTT broker`);
  client.subscribe("shopfloor/instruction");

  // ===== Heartbeat loop =====
  setInterval(async () => {
    try {
      await axios.post(BACKEND_HEARTBEAT_URL, { shopfloorId });
      console.log(`${shopfloorId} heartbeat sent`);
    } catch (err) {
      console.error(`${shopfloorId} heartbeat failed:`, err.message);
    }
  }, HEARTBEAT_INTERVAL);
});

// ===== Handle incoming instructions =====
client.on("message", async (topic, message) => {
  if (topic === "shopfloor/instruction") {
    const instruction = JSON.parse(message.toString());
    if ((instruction.ShopFloorID || "").toLowerCase() !== shopfloorId.toLowerCase()) return;

    console.log(`\n${shopfloorId} Received Instructions:`, instruction);

    // 🔹 Update Remaining based on MES allocation
    if (instruction.Target !== undefined && instruction.Target !== null) {
      remainingCapacity = Math.max(remainingCapacity - instruction.Target, 0);
    }

    // Simulate production
    const defective = Math.floor(Math.random() * 10);
    const produced = Math.max((instruction.Target || 0) - defective, 0);

    const report = {
      ShopFloorID: shopfloorId,
      OrderID: instruction.OrderID,
      Equipment: instruction.Equipment,
      Produced: produced,
      Defective: defective,
      Remaining: remainingCapacity,
      timestamp: new Date().toISOString(),
    };

    console.log(`${shopfloorId} -> MES (publish shopfloor/report):`, report);
    client.publish("shopfloor/report", JSON.stringify(report), { qos: 1 });

    // 🔹 Save report & update remaining capacity in MongoDB
    const collection = getShopfloorCollection(shopfloorId);
    await collection.insertOne({ type: "report", ...report });
    await collection.updateOne(
      { type: "capacity" },
      { $set: { remainingCapacity } },
      { upsert: true }
    );
  }
});

// ===== HTTP endpoint to update weekly capacity =====
app.post("/updateCapacity", async (req, res) => {
  const { capacity } = req.body;
  if (typeof capacity !== "number" || capacity < 0) return res.status(400).json({ success: false, message: "Invalid capacity" });

  weeklyCapacity = capacity;
  remainingCapacity = capacity;

  console.log(`${shopfloorId} weekly capacity updated to: ${weeklyCapacity}`);

  // 🔹 Notify MES
  client.publish("shopfloor/report", JSON.stringify({ ShopFloorID: shopfloorId, Remaining: remainingCapacity, timestamp: new Date().toISOString() }), { qos: 1 });

  // 🔹 Save to MongoDB
  const collection = getShopfloorCollection(shopfloorId);
  await collection.insertOne({ type: "capacity", weeklyCapacity, remainingCapacity, timestamp: new Date() });

  return res.json({ success: true, message: `Capacity updated to ${weeklyCapacity}` });
});

// ===== HTTP endpoint to fetch current capacity & remaining =====
app.get("/getCapacity", async (req, res) => {
  try {
    let remaining = remainingCapacity;
    let capacity = weeklyCapacity;

    if (req.query.orderID) {
      try {
        const mesRes = await axios.get(`http://localhost:4000/shopfloor/status?orderID=${req.query.orderID}`);
        const sfStatus = mesRes.data.find(sf => sf.ShopFloorID.toLowerCase() === shopfloorId);
        if (sfStatus) {
          remaining = sfStatus.Remaining ?? remainingCapacity;
          capacity = sfStatus.Capacity ?? weeklyCapacity;
        }
      } catch {
        // MES not reachable, fallback to local DB
        const collection = getShopfloorCollection(shopfloorId);
        const lastCap = await collection.find({ type: "capacity" }).sort({ timestamp: -1 }).limit(1).toArray();
        if (lastCap.length > 0) {
          remaining = lastCap[0].remainingCapacity;
          capacity = lastCap[0].weeklyCapacity;
        }
      }
    }

    return res.json({ capacity, remaining });
  } catch (err) {
    console.error("Failed to fetch remaining from MES:", err.message);
    return res.json({ capacity: weeklyCapacity, remaining: remainingCapacity });
  }
});

// ===== Mark order as complete =====
app.post("/completeOrder", async (req, res) => {
  const { orderId, Produced, Defective, EquipmentUsed, ShopFloorID } = req.body;

  if (!orderId || !ShopFloorID) 
    return res.status(400).json({ success: false, message: "OrderID and ShopFloorID required" });

  try {
    const collection = getShopfloorCollection(ShopFloorID);

    // Only update Status, timestamp, Produced, Defective, EquipmentUsed
    await collection.updateMany(
      { OrderID: orderId, type: "report" },
      { 
        $set: { 
          Status: "Completed",
          timestamp: new Date().toISOString(),
          Produced: Produced,
          Defective: Defective,
          EquipmentUsed: EquipmentUsed
        } 
      }
    );

    // Optionally publish to MES
    client.publish(
      "shopfloor/report",
      JSON.stringify({ 
        ShopFloorID, 
        OrderID: orderId, 
        Status: "Completed", 
        timestamp: new Date().toISOString(),
        Produced,
        Defective,
        EquipmentUsed
      }),
      { qos: 1 }
    );

    res.json({ success: true, message: "Order marked completed with all data" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Failed to complete order" });
  }
});
// ===== Update MES status (Accept / Reject) =====
app.post("/updateMESStatus", async (req, res) => {
  const { orderId, status } = req.body;
  if (!orderId || !status)
    return res.status(400).json({ success: false, message: "Missing data" });

  const collection = getShopfloorCollection(shopfloorId);

  // ✅ Store MESStatus in MongoDB
  await collection.updateMany(
    { OrderID: orderId, type: "report" },
    { $set: { MESStatus: status } }
  );

  return res.json({ success: true, message: `Status updated to ${status}` });
});


// ===== Comments Endpoints =====
app.post("/comment", async (req, res) => {
  const { orderId, comment } = req.body;
  if (!orderId || !comment) return res.status(400).json({ success: false, message: "Order ID and comment required" });

  const logEntry = { orderId, comment, timestamp: new Date().toISOString() };
  commentsLog.push(logEntry);

  console.log(`${shopfloorId} received comment for Order ${orderId}:`, comment);

  const collection = getShopfloorCollection(shopfloorId);
  await collection.insertOne({ type: "comment", ...logEntry });

  return res.json({ success: true, message: "Comment received" });
});

app.get("/comments", async (req, res) => {
  const collection = getShopfloorCollection(shopfloorId);
  const comments = await collection.find({ type: "comment" }).toArray();
  return res.json(comments);
});

app.get("/allData", async (req, res) => {
  const collection = getShopfloorCollection(shopfloorId);
  const allData = await collection.find({}).toArray();
  return res.json(allData);
});

// ===== Start HTTP server =====
// (Already started at the top of the file)
