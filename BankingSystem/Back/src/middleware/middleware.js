// custom error handler
const {prisma} = require("../utils/db")
const logger = require("../utils/logger")
const {validationResult} = require("express-validator")
const jwt = require("jsonwebtoken")
const {SECRET} = require("../config/env")


const errorHandler = (error, request, response, next) => {
    logger.error(error.message)
    
    if (error.name === "JsonWebTokenError"){
        response.status(401).json({ "Error": 'Invalid Token' })
    }else if (error.name === "TokenExpiredError"){
        response.status(401).json({ "Error": 'Token Expired' })
    }else if (error.code === "P2002"){
        response.status(409).json({ "Prisma Error": 'Duplicate Entry' })
    }else if (error.code === "P2025"){
        response.status(404).json({ "Prisma Error": 'Record not Found in DB' })
    }else if (error.message) {
        response.status(400).json({ [error.name]: error.message })
    }else{
        response.status(500).json({ "Error from Handler": 'Internal Server Error' })
    }
}

const requestLogger = (request, response, next) => {

    const SENSITIVE = ["password", "confirmPW"]
    const filteredBody = { ...request.body } 

    for (const word of SENSITIVE){
        if (word in filteredBody){
            filteredBody[word] = "*****"
        }
    }

    logger.info('----------')
    logger.info('Method:', request.method)
    logger.info('Path:  ', request.path)
    logger.info('Body:  ', filteredBody)
    logger.info('----------')
    next()
}


// for validating @routes input fields before posting to /register or /login
const validate = (request, response, next) => {
    const errors = validationResult(request)
    
    if (!errors.isEmpty()) {
        return response.status(400).json({ errors: errors.array() })
    }
    next()
}


// token only needed after login
// or @routes where login is required
const tokenExtractor = (request, response, next) => {
  const authorization = request.get("authorization")

  // no Bearer auth found, just move onto the next middleware
  if (authorization && authorization.startsWith("Bearer")){
    const Extractedtoken =  authorization.replace("Bearer ", "")
    request.token = Extractedtoken
  }

  next()
}


// find who made the request
const userExtractor = async (request, response, next) => {
    const decodedToken = jwt.verify(request.token, SECRET)

    if (!decodedToken?.id){
        return response.status(401).send({ErrorInUserExtractor: "User ID not Found in the request"})
    }

    request.user = await prisma.user.findUnique({
        where: {id: decodedToken.id}
    })

    if (!request.user){
        return response.status(401).send({UserNotFound: "The user does not exist"})
    }

    
    if (!request.user.isActive){
            return response.status(401).send({UserNotActive: "The user is not active"}) 
    }

    next()
}

module.exports = {errorHandler, requestLogger, validate, tokenExtractor, userExtractor}