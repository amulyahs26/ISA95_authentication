// ERP using MQTT
const mqtt = require("mqtt");
const client = mqtt.connect("mqtt://localhost:1883");

client.on("connect", () => {
    console.log("ERP connected to MQTT broker");

    client.subscribe("mes/report");

    const productionOrder = {
        ProductionScheduleID: "PO-2025-001",
        Product: { MaterialID: "COLA123", Description: "500ml Cola Bottle"},
        Quantity: { Requested: 10000, Unit: "bottles"},
        Equipment: {Line: "Line-1", workerCenter: "FillingPlant-A"}
    };
    console.log("\n ERP -> MES (publish mes/order)");
    console.log(productionOrder);

    client.publish("mes/order", JSON.stringify(productionOrder));
});

//Receive production report
client.on("message", (topic,message) => {
    if (topic === "mes/report") {
        console.log("\n ERP Received Final Production Report:");
        console.log(JSON.parse(message.toString()));
    }
});