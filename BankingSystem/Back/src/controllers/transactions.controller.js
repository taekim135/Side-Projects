const { response } = require("express")
const transactionService = require("../services/transactions.service")

// api handler functions

const makeDeposit = async (request,response) => {
    const {id} = request.user
    const {accountNum, amount} = request.body

    const result = await transactionService.depositMoney(amount,id,accountNum)
    response.status(200).send(result)
}


const makeWithDraw = async (request,response) => {
    const {id} = request.user
    const {accountNum, amount} = request.body

    const result = await transactionService.withdrawMoney(amount,id,accountNum)
    response.status(200).send(result)
}

const makeTransfer = async (request,response) => {
    const {id} = request.user
    const {fromAccountNum, toAccountNum, amount} = request.body

    const result = await transactionService.transferMoney
                            (amount, id, fromAccountNum, toAccountNum)
    response.status(200).send(result)
}

module.exports = {makeDeposit, makeWithDraw, makeTransfer}