// MES with MongoDB storage
const mqtt = require("mqtt");
const { MongoClient } = require("mongodb");

const client = mqtt.connect("mqtt://localhost:1883");
const mongoUrl = "mongodb://localhost:27017";
const dbName = "ISA95_Factory";

let db, eventsCollection, reportsCollection;

// Buffer for shopfloor reports
let shopfloorReports = {};

MongoClient.connect(mongoUrl).then(mongoClient => {
    console.log("Connected to MongoDB");
    db = mongoClient.db(dbName);
    eventsCollection = db.collection("events");
    reportsCollection = db.collection("reports");
})
.catch(err => console.error(" MongoDB Error:", err));

client.on("connect", () => {
    console.log("MES connected to MQTT broker");
    client.subscribe("mes/order");
    client.subscribe("shopfloor/report");
    client.subscribe("shopfloor/events");
});

client.on("message", async (topic, message) => {
    if (topic === "mes/order") {
        const order = JSON.parse(message.toString());
        console.log("\n MES Received Production Order:", order);

        const instruction = {
            OrderID: order.ProductionScheduleID,
            MaterialID: order.Product.MaterialID,
            Target: order.Quantity.Requested / 2,
            Equipment: order.Equipment.Line
        };
        console.log("\n MES -> ShopFloor Instruction:", instruction);
        client.publish("shopfloor/instruction", JSON.stringify(instruction));
    }

    if (topic === "shopfloor/events") {
        const event = JSON.parse(message.toString());
        console.log("MES Received Real-Time Event:", event);

        try {
            await eventsCollection.insertOne(event);
        } catch (err) {
            console.error("Failed to insert event:", err);
        }

        if (event.EventType === "DEFECT" && event.DefectiveSoFar > 10) {
            console.log("MES ALERT: Too many defects!");
        }
    }

    if (topic === "shopfloor/report") {
        const report = JSON.parse(message.toString());

        // Identify which shopfloor sent the data
        const shopfloorId = report.ShopFloorID; 
        console.log(`\n MES Received Report from ${shopfloorId}:`, report);

        
        shopfloorReports[shopfloorId] = report;

        // If both shopfloors have reported, process together
        if (shopfloorReports["shopfloor1"] && shopfloorReports["shopfloor2"]) {
            console.log("\n MES Received BOTH Shopfloor Reports");
            console.log("Shopfloor1 Report:", shopfloorReports["shopfloor1"]);
            console.log("Shopfloor2 Report:", shopfloorReports["shopfloor2"]);

            try {
                await reportsCollection.insertOne({
                    shopfloor1: shopfloorReports["shopfloor1"],
                    shopfloor2: shopfloorReports["shopfloor2"],
                    timestamp: new Date()
                });
            } catch (err) {
                console.error("Failed to insert combined report:", err);
            }

           
            const productionReport = {
                ProductionScheduleID: shopfloorReports["shopfloor1"].OrderID,
                Status: "Completed",
                Quantity: {
                    Produced: shopfloorReports["shopfloor1"].Produced + shopfloorReports["shopfloor2"].Produced,
                    Defective: shopfloorReports["shopfloor1"].Defective + shopfloorReports["shopfloor2"].Defective,
                    Unit: "bottles"
                },
                EquipmentUsed: [
                    shopfloorReports["shopfloor1"].Equipment,
                    shopfloorReports["shopfloor2"].Equipment
                ]
            };

            console.log("\n MES -> ERP Final Combined Report:", productionReport);
            client.publish("mes/report", JSON.stringify(productionReport));

            // Reset buffer for next batch
            shopfloorReports = {};
        }
    }
});
