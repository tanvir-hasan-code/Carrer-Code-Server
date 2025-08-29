const express = require("express");
const app = express();
const jwt = require('jsonwebtoken');
const cookieParser = require('cookie-parser')
require("dotenv").config();
const cors = require("cors");
const port = process.env.PORT || 5000;

app.use(cors({
  origin: ['http://localhost:5173'],
  credentials: true
}));
app.use(express.json());
app.use(cookieParser());

// Firebase admin SetUp

const admin = require("firebase-admin");


const decoded = Buffer.from(process.env.FIREBASE_SERVICE_KEY, "base64").toString('utf8');
const serviceAccount = JSON.parse(decoded);

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});


const logger = (req, res, next) => {
  console.log("inside the logger middleware")
  next()
}


const verifyToken = (req, res, next) => {

  const token = req?.cookies?.token
  if (!token) {
    return res.status(401).send({message: "unauthorized access"})
  }
  // verify token
  jwt.verify(token, process.env.JWT_ACCESS_SECRET, (error, decoded) => {
    if (error) {
      return res.status(401).send({message: "unauthorized access"})
    }
    req.decoded = decoded
    next()
  })
}

// VerifyFirebase Token 

const verifyFirebaseToken = async(req, res, next) => {
  const authHead = req.headers.authorization;
  const token = authHead.split(" ")[1];
  if (!token) {
    return res.status(401).send({message: "Unauthorized access"})
  }
  const userInfo = await admin.auth().verifyIdToken(token);
  req.token = userInfo;
  next()
}

const verifyTokenEmail = (req, res, next) => {
  if (req.query.email !== req.token.email) {
    return res.status(403).send({message: "forbidden access"})
  }
  next()
}

const { MongoClient, ServerApiVersion, ObjectId } = require("mongodb");
const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.ot8ggjo.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0`;

const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});

async function run() {
  try {
    // await client.connect();
    const jobCollections = client.db("careerCodeDB").collection("jobs");
    const applicationCollections = client
      .db("careerCodeDB")
      .collection("application");

    app.get("/", (req, res) => {
      res.send("Hello From Career Code Root Files");
    });


    app.get('/jobs/applications', async (req, res) => {
      const email = req.query.email;
      const quarry = { hr_email: email };
      const result = await jobCollections.find(quarry).toArray();


      //Should Not Be Userd no better Way  

      for (const job of result) {
        const applicationQuery = { id: job._id.toString() }
        const application_count = await applicationCollections.countDocuments(applicationQuery)
        job.application_count = application_count
      }
      res.send(result)


    })

    app.get("/jobs", async (req, res) => {

      const email = req.query.email;
      const quarry = {};

      if (email) {
        quarry.hr_email = email
      }

      const result = await jobCollections.find(quarry).toArray();
      res.send(result);
    });

    app.get("/jobs/:id", async (req, res) => {
      const { id } = req.params;
      const quarry = { _id: new ObjectId(id) };
      const result = await jobCollections.findOne(quarry);
      res.send(result);
    });

    // jwt token  api 

    app.post("/jwt", async (req, res) => {
      const {email} = req.body;
      const user = { email };

      const token = jwt.sign(user, process.env.JWT_ACCESS_SECRET, {expiresIn: "1h"})
      // set token in the cookie

      res.cookie('token', token, {
        httpOnly: true,
        secure: false
      })



      res.send({token})

    })


    
    app.post("/jobs", async (req, res) => {
      const newJob = req.body;
      const result = await jobCollections.insertOne(newJob);
      res.send(result)
    });
    
    




    app.patch("/applications/:id", async (req, res) => {
      const id = req.params.id;
      const filter = { _id: new ObjectId(id)}
      const updateDocs = {
        $set: {
          status: req.body.status
        }
      }

      const result = await applicationCollections.updateOne(filter, updateDocs);
      res.send(result)
    })

    app.get("/applications", verifyFirebaseToken, verifyTokenEmail, async (req, res) => {
      const email = req.query.email;

      const applicant = {
        applicant: email,
      };

      const result = await applicationCollections.find(applicant).toArray();

      // bad way to aggregate data

      for (const application of result) {
        const jobId = application.id;
        const jobQuery = { _id: new ObjectId(jobId) }
        const job = await jobCollections.findOne(jobQuery);
        application.company = job?.company;
        application.title = job?.title;
        application.company_logo = job?.company_logo;
      }

      

      res.send(result);
    });

    app.post("/applications", async (req, res) => {
      const application = req.body;
      const result = await applicationCollections.insertOne(application);
      res.send(result);
    });

    app.get("/applications/job/:job_id", async (req, res) => {
      const id = req.params.job_id;
      const quarry = { id: id }
      const result = await applicationCollections.find(quarry).toArray();
      res.send(result)
    })

    // await client.db("admin").command({ ping: 1 });
    // console.log(
    //   "Pinged your deployment. You successfully connected to MongoDB!"
    // );
  } finally {
    // await client.close();
  }
}
run().catch(console.dir);

app.listen(port, () => {
  console.log(`Recipe Book Server Running Port is ${port}`);
});


