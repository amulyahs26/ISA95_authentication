//shopfloor using MQTT
const mqtt = require("mqtt");
const client = mqtt.connect("mqtt://localhost:1883");

client.on("connect", () => {
    console.log("ShopFloor connected to MQTT broker");
    client.subscribe("shopfloor/instruction");
});

client.on("message", (topic, message) => {
    if(topic === "shopfloor/instruction") {
        const instruction = JSON.parse(message.toString());
        console.log("\n ShopFloor Recieved Insturctions");
        console.log(instruction);

        //Simulate production
        const defective = Math.floor(Math.random() *100);
        const report = {
            OrderID: instruction.OrderID,
            Equipment: instruction.Equipment,
            Produced: instruction.Target-defective,
            Defective: defective
        };

        console.log("\n ShopFloor -> MES (publish shopfloor/report):");
        console.log(report);

        client.publish("shopfloor/report", JSON.stringify(report));
    }
});