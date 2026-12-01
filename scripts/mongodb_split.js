const { MongoClient } = require('mongodb');

// Use your unauthenticated fallback or your .env credentials
const MONGO_URI = process.env.MONGODB_URI || "mongodb://straps_mongo:27017/straps_sensor_data";

async function migrate() {
    const client = new MongoClient(MONGO_URI);
    
    try {
        await client.connect();
        console.log("🟢 Connected to MongoDB");
        const db = client.db("straps_sensor_data");
        
        const rawStreams = db.collection("raw_pose_streams");
        const summaries = db.collection("session_summaries");
        const telemetry = db.collection("raw_telemetry");

        const cursor = rawStreams.find({});
        let count = 0;

        for await (const doc of cursor) {
            // 1. Create the lightweight summary document USING THE SAME _ID
            const summaryDoc = {
                _id: doc._id, // Keeps Postgres link intact!
                userId: doc.userId,
                created_at: doc.created_at,
                exercise_summary: doc.exercise_summary || [],
                heart_rate_summary: doc.heart_rate_summary || null,
                gait_summary: doc.gait_summary || null,
                rom_summary: doc.rom_summary || null
            };

            // 2. Create the heavy telemetry document linking back to the summary
            const telemetryDoc = {
                sessionId: doc._id, // Foreign key linking to the summary
                userId: doc.userId,
                exercise_data: doc.exercise_data || [],
                heart_rate_samples: doc.heart_rate_samples || [],
                gait_data: doc.gait_data || null,
                rom_data: doc.rom_data || null
            };

            // 3. Insert both
            await summaries.insertOne(summaryDoc);
            await telemetry.insertOne(telemetryDoc);
            
            count++;
            console.log(`Migrated session ${doc._id} for user ${doc.userId}`);
        }

        console.log(`✅ Successfully split ${count} documents into two collections.`);
        console.log(`⚠️ You can now safely rename or drop the old 'raw_pose_streams' collection via your GUI.`);

    } catch (err) {
        console.error("❌ Migration failed:", err);
    } finally {
        await client.close();
    }
}

migrate();