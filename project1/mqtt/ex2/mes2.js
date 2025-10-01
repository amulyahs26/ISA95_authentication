//MES with MongoDB storage
const mqtt = require("mqtt");
const { MongoClient } = require("mongodb");

const client = mqtt.connect("mqtt://localhost:1883");
const mongoUrl = "mongodb://localhost:27017";
const dbName = "ISA95_Factory";

let db, eventsCollection, reportsCollection;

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

client.on("message",async (topic, message) => {
    if(topic === "mes/order"){
        const order = JSON.parse(message.toString());
        console.log("\n MES Received Production Order:", order);

        const instruction = {
            OrderID: order.ProductionScheduleID,
            MaterialID: order.Product.MaterialID,
            Target: order.Quantity.Requested,
            Equipment: order.Equipment.Line
        };
        console.log("\n MES -> ShopFloor Instruction:", instruction);
        client.publish("shopfloor/instruction", JSON.stringify(instruction));
    }
    if (topic === "shopfloor/events"){
        const event = JSON.parse(message.toString());
        console.log("MES Received Real-Time Event:", event);

        try{
            await eventsCollection.insertOne(event);
        }catch(err){
            console.error("Failed to insert event:",err);
        }

        if (event.EventType === "DEFECT" && event.DefectiveSoFar > 10){
            console.log("MES ALERT: Too many defects!");
        }
    }

    if(topic === "shopfloor/report"){
        const report = JSON.parse(message.toString());
        console.log("\n MES Received Final Report:", report);

        try {
            await reportsCollection.insertOne(report);
        }catch(err){
            console.error("Failed to insert report:",err);
        }

        const productionReport = {
            ProductionScheduleID: report.OrderID,
            Status: "Completed",
            Quantity: {
                Produced: report.Produced,
                Defective: report.Defective,
                Unit: "bottles"
            },
            EquipmentUsed: [report.Equipment]
        };

        console.log("\n MES -> ERP Report:", productionReport);
        client.publish("mes/report", JSON.stringify(productionReport));
    }
});