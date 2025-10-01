// shopfloor using MQTT
const mqtt = require("mqtt");

const shopfloorId = process.argv[2] || "shopfloor2";

const client = mqtt.connect("mqtt://localhost:1883");

client.on("connect", () => {
    console.log(`${shopfloorId} connected to MQTT broker`);
    client.subscribe("shopfloor/instruction");
});

client.on("message", (topic, message) => {
    if (topic === "shopfloor/instruction") {
        const instruction = JSON.parse(message.toString());

        // Only process if this shopfloor is the target
        if (instruction.ShopFloorID !== shopfloorId) {
            return; // ignore instructions meant for others
        }

        console.log(`\n ${shopfloorId} Received Instructions`);
        console.log(instruction);

        // Simulate production
        const defective = Math.floor(Math.random() * 100);
        const report = {
            ShopFloorID: shopfloorId,
            OrderID: instruction.OrderID,
            Equipment: instruction.Equipment,
            Produced: instruction.Target - defective,
            Defective: defective
        };

        console.log(`\n ${shopfloorId} -> MES (publish shopfloor/report):`);
        console.log(report);

        client.publish("shopfloor/report", JSON.stringify(report));
    }
});
