const { CosmosClient } = require("@azure/cosmos");

const cosmosEndpoint = "https://amulyadb.documents.azure.com:443/";
const cosmosKey = "rA5UOeYXnpZrC71Tjx3SWiIXlvdoCTIRaDPAGM8iJvW5rMRw62EFMP6kIGsFM2KEBFDekM2Zy533ACDbz8NkvA==";

const databaseId = "database1";
const containerId = "container1";

const cosmosClient = new CosmosClient({ endpoint: cosmosEndpoint, key: cosmosKey });
const database = cosmosClient.database(databaseId);
const container = database.container(containerId);

// keep track of last processed timestamp
let lastProcessedTime = new Date().toISOString();  

async function readItems() {
    try {
        const query = {
            query: "SELECT * FROM c WHERE c.timestamp > @lastProcessed ORDER BY c.timestamp ASC",
            parameters: [
                { name: "@lastProcessed", value: lastProcessedTime }
            ]
        };

        const { resources: items } = await container.items.query(query).fetchAll();

        if (items.length > 0) {
            console.log("New Documents from Cosmos DB: ");
            for (const item of items) {
                console.log(JSON.stringify(item, null, 2));
            }

            // update lastProcessedTime to the latest item’s timestamp
            lastProcessedTime = items[items.length - 1].timestamp;
        } else {
            console.log("No new documents since last check.");
        }

    } catch (err) {
        console.error("Error reading from Cosmos:", err);
    }
}

// Run every 30 seconds 
setInterval(readItems, 30000);
