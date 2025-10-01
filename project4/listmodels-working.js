const { DefaultAzureCredential } = require("@azure/identity");
const { DigitalTwinsClient } = require("@azure/digital-twins-core");

const adtUrl = "https://digitaltwin01.api.wcus.digitaltwins.azure.net"; // ADT hostname

async function main(){
    const credential = new DefaultAzureCredential();
    const client = new DigitalTwinsClient(adtUrl, credential);
    
    console.log("Listing all models in ADT...\n");
    try{
        const models = client.listModels();
        for await (const model of models) {
            console.log(" -> ", model.id);
        }
    } catch(err) {
        console.error("Error listing models:", err);
    }
}

main();