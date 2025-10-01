const mqtt = require("mqtt");
const { MongoClient } = require("mongodb");
const express = require("express");
// const { CosmosClient } = require("@azure/cosmos"); // ⬅️ commented CosmosDB import
const cors = require("cors");

// ===== MQTT Setup =====
const client = mqtt.connect("mqtt://localhost:1883");

// ===== MongoDB Setup =====
const mongoUrl = "mongodb://localhost:27017";
const dbName = "ISA95_Factory";
let db, reportsCollection;

// ===== CosmosDB Setup (COMMENTED OUT) =====
// const cosmosEndpoint = "https://amulyadb.documents.azure.com:443/";
// const cosmosKey = "M1rumH3106kUSWB8zUW59gsDvPGwdyBvgBKuYDqtIRZTIr11R3IKIsNbk1ElPIxPSVINvr5jhnMHACDbo2SUGg==";
// const cosmosDatabaseId = "database1";
// const cosmosContainerId = "container1";
// const cosmosClient = new CosmosClient({ endpoint: cosmosEndpoint, key: cosmosKey });
// let cosmosContainer;

// async function initCosmos() {
//   try {
//     const { database } = await cosmosClient.databases.createIfNotExists({ id: cosmosDatabaseId });
//     const { container } = await database.containers.createIfNotExists({ id: cosmosContainerId });
//     cosmosContainer = container;
//     console.log("Connected to CosmosDB");
//   } catch (err) {
//     console.error("CosmosDB Error:", err);
//   }
// }
// initCosmos();

// ===== Reports Buffer =====
const reportsBuffer = {};
let currentOrder = null; // store ERP order for allocation
let orders = [];         // in-memory order storage

// ===== Shopfloors =====
const SHOPFLOORS = [
  { id: "shopfloor1", url: "http://localhost:5101" },
  { id: "shopfloor2", url: "http://localhost:5102" },
  { id: "shopfloor3", url: "http://localhost:5103" },
  { id: "shopfloor4", url: "http://localhost:5104" },
  { id: "shopfloor5", url: "http://localhost:5105" },
];

// ===== Connect to MongoDB =====
MongoClient.connect(mongoUrl)
  .then((mongoClient) => {
    console.log("Connected to MongoDB");
    db = mongoClient.db(dbName);
    reportsCollection = db.collection("reports");
  })
  .catch((err) => console.error("MongoDB Error:", err));

// ===== Initialize Shopfloor Status for Order =====
async function initShopfloorStatus(orderID) {
  for (const sf of SHOPFLOORS) {
    const existing = await reportsCollection.findOne({ ShopFloorID: sf.id, OrderID: orderID, type: "shopfloor_status" });
    if (!existing) {
      try {
        const res = await fetch(`${sf.url}/getCapacity`);
        const data = await res.json();
        await reportsCollection.insertOne({
          ShopFloorID: sf.id,
          Capacity: data.capacity,
          Remaining: data.capacity,
          OrderID: orderID,
          LastActive: null,
          type: "shopfloor_status",
        });
      } catch (err) {
        console.error(`Failed to fetch capacity for ${sf.id}:`, err);
      }
    }
  }
}

// ===== MQTT Handlers =====
client.on("connect", () => {
  console.log("MES connected to MQTT broker");
  client.subscribe("mes/order");         // ERP -> MES order
  client.subscribe("shopfloor/report");  // Shopfloors -> MES reports
});

client.on("message", async (topic, message) => {
  if (topic === "mes/order") {
    const order = JSON.parse(message.toString());
    console.log("\nMES Received Production Order from ERP:", order);

    currentOrder = order; 
    orders.push({ ...order, timestamp: new Date().toISOString() });

    // Initialize shopfloor status
    initShopfloorStatus(order.ProductionScheduleID || order.OrderID);
  }

  if (topic === "shopfloor/report") {
    const report = JSON.parse(message.toString());
    console.log(`\nMES Received Report from ${report.ShopFloorID}:`, report);

    // Store in MongoDB
    try {
      await reportsCollection.insertOne(report);
      console.log("Report stored in MongoDB");
    } catch (err) {
      console.error("Failed to insert report into MongoDB:", err);
    }

    // Store in CosmosDB (COMMENTED OUT)
    // try {
    //   await cosmosContainer.items.create(report);
    //   console.log("Report stored in CosmosDB");
    // } catch (err) {
    //   console.error("Failed to insert report into CosmosDB:", err);
    // }

    // Buffer reports
    if (!reportsBuffer[report.OrderID]) reportsBuffer[report.OrderID] = [];
    reportsBuffer[report.OrderID].push(report);

    // When all 5 shopfloors have reported
    if (reportsBuffer[report.OrderID].length === 5) {
      const [r1,r2,r3,r4,r5] = reportsBuffer[report.OrderID];
      const combined = {
        ProductionScheduleID: report.OrderID,
        Status: "Completed",
        Quantity: {
          Produced: r1.Produced+r2.Produced+r3.Produced+r4.Produced+r5.Produced,
          Defective: r1.Defective+r2.Defective+r3.Defective+r4.Defective+r5.Defective,
          Unit: "bottles",
        },
        EquipmentUsed: [r1.Equipment,r2.Equipment,r3.Equipment,r4.Equipment,r5.Equipment],
        timestamp: new Date().toISOString(),
      };
      console.log("\nMES -> ERP Combined Report:", combined);
      client.publish("mes/report", JSON.stringify(combined));

      try {
        await reportsCollection.insertOne(combined);
        // await cosmosContainer.items.create(combined); // ⬅️ commented
        console.log("Combined report stored in MongoDB");
      } catch (err) {
        console.error("Failed to store combined report:", err);
      }

      delete reportsBuffer[report.OrderID];
    }
  }
});

// ===== Express API =====
const app = express();
const PORT = 4000;

app.use(express.json());
app.use(cors({ origin: "http://localhost:3000", credentials: true }));

// ===== Orders =====
app.post("/order", (req, res) => {
  const order = { ...req.body, timestamp: new Date().toISOString() };
  orders.push(order);
  initShopfloorStatus(order.ProductionScheduleID || order.OrderID);
  res.status(201).json({ message: "Order received", order });
});

app.get("/order/latest", (req, res) => {
  if (orders.length === 0) return res.status(404).json({ error: "No orders yet" });
  res.json(orders[orders.length - 1]);
});

// ===== Allocate Orders =====
app.post("/allocate", async (req, res) => {
  try {
    const { OrderID, allocations, MaterialID, lineSelections } = req.body;
    if (!OrderID || !allocations || !lineSelections) {
      return res.status(400).json({ error: "Invalid request" });
    }

    for (const [sf, target] of Object.entries(allocations)) {
      // Fetch current shopfloor status from MongoDB
      const sfStatus = await reportsCollection.findOne({
        ShopFloorID: sf.toLowerCase(),
        OrderID,
        type: "shopfloor_status",
      });

      if (!sfStatus) {
        console.warn(`No status found for ${sf}, skipping allocation`);
        continue;
      }

      // Check remaining capacity
      if (target > sfStatus.Remaining) {
        console.warn(
          `Allocation exceeds remaining capacity for ${sf}: target=${target}, remaining=${sfStatus.Remaining}`
        );
        continue; // skip instead of failing entire allocation
      }

      // Update remaining capacity in MongoDB
      await reportsCollection.updateOne(
        { ShopFloorID: sf.toLowerCase(), OrderID, type: "shopfloor_status" },
        { $inc: { Remaining: -target }, $set: { LastActive: new Date().toISOString() } }
      );
      
      const updatedStatus = await reportsCollection.findOne({
        ShopFloorID: sf.toLowerCase(),
        OrderID,
        type: "shopfloor_status",
      });
      // Construct instruction
      const instruction = {
        OrderID,
        MaterialID,
        Target: target,
        Equipment: lineSelections[sf],
        ShopFloorID: sf.toLowerCase(),
        Remaining: updatedStatus ? updatedStatus.Remaining : null,
      };

      // Publish to MQTT with QoS 1 for reliability
      client.publish("shopfloor/instruction", JSON.stringify(instruction), { qos: 1 }, (err) => {
        if (err) console.error(`Failed to send instruction to ${sf}:`, err);
        else console.log(`MES -> ${sf} Instruction sent:`, instruction);
      });
    }

    // Store allocation document
    const allocationDoc = {
      OrderID,
      allocations,
      lineSelections,
      timestamp: new Date().toISOString(),
      Status: "Allocated",
      type: "allocation",
    };

    await reportsCollection.insertOne(allocationDoc);
    // await cosmosContainer.items.create(allocationDoc); // ⬅️ commented

    res.json({ message: "Allocation processed & instructions sent", allocations, lineSelections });
  } catch (err) {
    console.error("Allocation error:", err);
    res.status(500).json({ error: "Failed to allocate order" });
  }
});

// ===== Shopfloor Status Endpoint =====
app.get("/shopfloor/status", async (req, res) => {
  const orderID = req.query.orderID;
  if (!orderID) return res.status(400).json({ error: "Missing orderID" });

  try {
    const status = await reportsCollection.find({ OrderID: orderID, type: "shopfloor_status" }).toArray();
    res.json(status);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch shopfloor status" });
  }
});

// ===== Reports Endpoints (only Mongo now) =====
app.get("/reports", async (req, res) => {
  try {
    let reports = await reportsCollection.find({}).sort({ timestamp: -1 }).toArray();
    res.json(reports);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch reports" });
  }
});

app.get("/reports/latest", async (req, res) => {
  try {
    let latestReport = await reportsCollection.findOne({}, { sort: { timestamp: -1 } });
    res.json(latestReport);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch latest report" });
  }
});

// ===== Start Server =====
app.listen(PORT, () => {
  console.log(`MES API server running at http://localhost:${PORT}`);
});
