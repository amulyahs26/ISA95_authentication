const { EventHubConsumerClient } = require("@azure/event-hubs");
const { CosmosClient } = require("@azure/cosmos");
const {BlobServerClient, StorageSharedKeyCredential, generateBlobSASQueryParameters, ContainerSASPermissions } = require("@azure/storage-blob");

const eventHubConnectionString = "Endpoint=sb://iothub-ns-amulyaioth-67004761-96b72472a4.servicebus.windows.net/;SharedAccessKeyName=iothubowner;SharedAccessKey=G/yadtS6fhXbrAxrrHdPxW9pilzXoDoKCAIoTLnBeoU=;EntityPath=amulyaiothub"
const consumerGroup = "$Default";
//  URI
const cosmosEndpoint = "https://amulyadb.documents.azure.com:443/";
const cosmosKey = "rA5UOeYXnpZrC71Tjx3SWiIXlvdoCTIRaDPAGM8iJvW5rMRw62EFMP6kIGsFM2KEBFDekM2Zy533ACDbz8NkvA==";

const databaseId = "database1";

const containerId ="container1";

const cosmosClient = new CosmosClient({endpoint: cosmosEndpoint, key: cosmosKey});
const database = cosmosClient.database(databaseId);
const container = database.container(containerId);


async function saveToCosmos(eventData){
    try {
        const item = {
            id: `${Date.now()}-${Math.random()}`,
            deviceId: eventData.systemProperties?.["iothub-connection-device-id"] || "unknown",
            timestamp: new Date().toISOString(),
            data: eventData.body
        };
        await container.items.create(item);
        console.log("Saved to Cosmos:", item);
    } catch (err){
        console.log("Error saving to cosmos:", err);
    }
}

async function main(){

    const consumerClient = new EventHubConsumerClient(
        consumerGroup,
        eventHubConnectionString
    );

    console.log("Listening for events from IoTHub");

    consumerClient.subscribe({
        processEvents: async (events, context) =>{
            for (const event of events){
                console.log("Event received:", event.body);
                await saveToCosmos(event);
            }
        },
        processError: async(err, context) => {
            console.log("Error in subscription:", err);
        }
    });

    process.stdin.resume();
}

main().catch((err) =>{
    console.error("Error running app:", err);
});

