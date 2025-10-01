const mqtt = require("mqtt");
const { MongoClient } = require("mongodb");
const express = require("express");
const { CosmosClient } = require("@azure/cosmos");

const client = mqtt.connect("mqtt://localhost:1883");

const mongoUrl = "mongodb://localhost:27017";
const dbName = "ISA95_Factory";
let db, reportsCollection;

const cosmosEndpoint = "https://amulyadb.documents.azure.com:443/";
const cosmosKey = "rA5UOeYXnpZrC71Tjx3SWiIXlvdoCTIRaDPAGM8iJvW5rMRw62EFMP6kIGsFM2KEBFDekM2Zy533ACDbz8NkvA==";
const cosmosDatabaseId = "database1";
const cosmosContainerId = "container1";

const cosmosClient = new CosmosClient({ endpoint: cosmosEndpoint, key: cosmosKey });
let cosmosContainer;

const reportsBuffer = {};

MongoClient.connect(mongoUrl)
  .then((mongoClient) => {
    console.log("Connected to MongoDB");
    db = mongoClient.db(dbName);
    reportsCollection = db.collection("reports");
  })
  .catch((err) => console.error("MongoDB Error:", err));

async function initCosmos() {
  try {
    const { database } = await cosmosClient.databases.createIfNotExists({ id: cosmosDatabaseId });
    const { container } = await database.containers.createIfNotExists({ id: cosmosContainerId });
    cosmosContainer = container;
    console.log("Connected to CosmosDB");
  } catch (err) {
    console.error("CosmosDB Error:", err);
  }
}
initCosmos();

client.on("connect", () => {
  console.log("MES connected to MQTT broker");
  client.subscribe("mes/order");
  client.subscribe("shopfloor/report");
});

client.on("message", async (topic, message) => {
  if (topic === "mes/order") {
    const order = JSON.parse(message.toString());
    console.log("\nMES Received Production Order:", order);

    const halfTarget = Math.floor(order.Quantity.Requested / 2);

    const instruction1 = {
      OrderID: order.ProductionScheduleID,
      MaterialID: order.Product.MaterialID,
      Target: halfTarget,
      Equipment: "Line-1",
      ShopFloorID: "shopfloor1",
    };

    const instruction2 = {
      OrderID: order.ProductionScheduleID,
      MaterialID: order.Product.MaterialID,
      Target: halfTarget,
      Equipment: "Line-2",
      ShopFloorID: "shopfloor2",
    };

    console.log("\nMES -> ShopFloor1 Instruction:", instruction1);
    console.log("\nMES -> ShopFloor2 Instruction:", instruction2);

    client.publish("shopfloor/instruction", JSON.stringify(instruction1));
    client.publish("shopfloor/instruction", JSON.stringify(instruction2));
  }

  if (topic === "shopfloor/report") {
    const report = JSON.parse(message.toString());
    console.log(`\nMES Received Report from ${report.ShopFloorID}:`, report);

    try {
      await reportsCollection.insertOne(report);
      console.log("Report stored in MongoDB");
    } catch (err) {
      console.error("Failed to insert report into MongoDB:", err);
    }

    try {
      await cosmosContainer.items.create(report);
      console.log("Report stored in CosmosDB");
    } catch (err) {
      console.error("Failed to insert report into CosmosDB:", err);
    }

    if (!reportsBuffer[report.OrderID]) {
      reportsBuffer[report.OrderID] = [];
    }
    reportsBuffer[report.OrderID].push(report);

    if (reportsBuffer[report.OrderID].length === 2) {
      const [r1, r2] = reportsBuffer[report.OrderID];
      const combined = {
        ProductionScheduleID: report.OrderID,
        Status: "Completed",
        Quantity: {
          Produced: r1.Produced + r2.Produced,
          Defective: r1.Defective + r2.Defective,
          Unit: "bottles",
        },
        EquipmentUsed: [r1.Equipment, r2.Equipment],
        timestamp: new Date().toISOString(),
      };

      console.log("\nMES -> ERP Combined Report:", combined);
      client.publish("mes/report", JSON.stringify(combined));

      try {
        await reportsCollection.insertOne(combined);
        await cosmosContainer.items.create(combined);
        console.log("Combined report stored in MongoDB & CosmosDB");
      } catch (err) {
        console.error("Failed to store combined report:", err);
      }

      delete reportsBuffer[report.OrderID];
    }
  }
});

const app = express();
const PORT = 4000;

app.get("/reports", async (req, res) => {
  try {
    const reports = await reportsCollection.find({}).sort({ timestamp: -1 }).toArray();
    res.json(reports);
  } catch (err) {
    console.error("Failed to fetch reports:", err);
    res.status(500).json({ error: "Failed to fetch reports" });
  }
});

app.get("/reports/latest", async (req, res) => {
  try {
    const latestReport = await reportsCollection.findOne({}, { sort: { timestamp: -1 } });
    if (!latestReport) {
      return res.status(404).json({ error: "No reports found" });
    }
    res.json(latestReport);
  } catch (err) {
    console.error("Failed to fetch latest report:", err);
    res.status(500).json({ error: "Failed to fetch latest report" });
  }
});

app.listen(PORT, () => {
  console.log(`MES API server running at http://localhost:${PORT}`);
});
