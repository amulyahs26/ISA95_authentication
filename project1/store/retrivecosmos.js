const { CosmosClient } = require("@azure/cosmos");
//const {BlobServerClient, StorageSharedKeyCredential, generateBlobSASQueryParameters, ContainerSASPermissions } = require("@azure/storage-blob");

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

async function readItems(){
    try {
        const query = "SELECT * FROM c ORDER BY c.timestamp DESC";
        const { resources: items } = await container.items.query(query).fetchAll();

        console.log("Documents from Cosmos DB: ");
        for (const item of items){
            console.log(JSON.stringify(item, null, 2));
        }
    }   catch(err){
        console.error("Error reading from Cosmos:", err);
    }
}
readItems();
