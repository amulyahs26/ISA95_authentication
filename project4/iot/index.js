const { EventHubConsumerClient } = require("@azure/event-hubs");
const { DefaultAzureCredential } = require("@azure/identity");
const { DigitalTwinsClient } = require("@azure/digital-twins-core");


const eventHubConnectionString = "Endpoint=sb://iothub-ns-amulyaioth-67004761-96b72472a4.servicebus.windows.net/;SharedAccessKeyName=iothubowner;SharedAccessKey=G/yadtS6fhXbrAxrrHdPxW9pilzXoDoKCAIoTLnBeoU=;EntityPath=amulyaiothub";
const eventHubName = "amulyaiothub";
const consumerGroup = "$Default";
const adtUrl = "https://digitaltwin01.api.wcus.digitaltwins.azure.net"; // ADT hostname

if(!eventHubConnectionString || !adtUrl) {
    console.error("Missing IOTHUB_CONNECTION or ADT_URL  environment variables");
}
const credential = new DefaultAzureCredential();
const adtclient = new DigitalTwinsClient(adtUrl, credential);

async function main() {
    console.log("Listening for IoT Hub telemetry...");

    const consumerClient = new EventHubConsumerClient(
        consumerGroup,
        eventHubConnectionString,
        eventHubName
    );

    consumerClient.subscribe({
        processEvents: async (events, context) => {
            for (const event of events) {
                try {
                    const deviceId = event.systemProperties["iothub-connection-device-id"];
                    const body = event.body;

                    console.log(`Telemetry from ${deviceId}:`, body);

                    const patch = [];
                    if (body.temperature !== undefined) {
                        patch.push({ op: "add", path: "/temperature", value: body.temperature});
                    }
                    if(body.humidity !== undefined) {
                        patch.push({op: "add", path:"/humidity", value: body.humidity});
                    }

                    if (patch.length >0) {
                        await adtclient.updateDigitalTwin(deviceId, patch);
                        console.log(`Twin ${deviceId} updated`);
                    }
                }   catch(err) {
                    console.error("Error processing event:", err.message);
                }
            }
        },
        processError: async (err, context) => {
            console.error("Error in event Hub subscription:", err.message)
        }
    });
}
main();