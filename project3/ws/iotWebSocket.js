const mqtt = require("mqtt");
const crypto = require("crypto");


const iotHubName = "amulyaiothub";
const host = `${iotHubName}.azure-devices.net`;
const deviceId = "amulya03";
const deviceKey = "c+mWG0xyNFBGZ2GHYMfuzRspMvbfsYwbWfM6EZGjhS4=";

function generateSasToken(resourseUri, key, expiryInMins) {
    const expiry = Math.floor(Date.now() / 1000)+ expiryInMins * 60;
    const stringTosign = encodeURIComponent(resourseUri) + "\n" + expiry;
    const hmac = crypto.createHmac("sha256", Buffer.from(key, "base64"));
    hmac.update(stringTosign);
    const signature = encodeURIComponent(hmac.digest("base64"));

    return `SharedAccessSignature sr=${encodeURIComponent(resourceUri)}&sig=${signature}&se=${expiry}`;
}

const resourceUri = `${host}/devices/${deviceId}`;
const sasToken = generateSasToken(resourceUri, deviceKey, 60); //valid for 1hr

const options = {
    clientId: deviceId,
    username: `${host}/${deviceId}/?api-version=2020-09-30`,
    password: sasToken,
    protocol: "wss",
    port: 443,
};

const client = mqtt.connect(`wss://${host}/$iothub/websocket`, options);

client.on("connect", () => {
    console.log("Connected to IoT Hub over WebSockets");

    const message = JSON.stringify({ temperature: 26, humidity: 65});
    client.publish(`devices/${deviceId}/messages/events/`, message, {}, (err) => {
        if(err) {
            console.error("Error sending message:", err);
        } else {
            console.log(" Telemetry sent:", message);
        }
    });
});

client.on("error", (err)=> {
    console.error("Connection error:", err);
});

client.on("close", () => {
    console.log("Connection closed");
});
