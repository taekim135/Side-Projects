const {prisma} = require("../utils/db")
const { fetchAccount } = require("./accounts.service")


const depositMoney = async (amount, userID, accountNum) => {
    if (amount <= 0) throw new Error("Deposit failed - Invalid Amount")
    
        // not sure if i'm meant to use this var
        // validation all inside fetchAccount method already
    const targetAccount = await fetchAccount(accountNum, userID)

    // one method as a whole for atomicity
    // multiple db writes all-or-nothing
    const result = await prisma.$transaction(async (tx) => {

        // since balanceCents is BigInt
        // amount is in regular number
        // if problem, use BigInt(amount)
        // 9/27 -> global conversion used

        const updatedAcc = await tx.account.update({
                                where: {
                                    accountNumber: accountNum
                                },
                                data: {
                                    balanceCents: {increment: amount}
                                }
                            })

        const updatedTrans = await tx.transaction.create({
            data:{
                toAccountId: updatedAcc.id,
                fromAccountId: null,
                amountCents: amount,
                type: "deposit",
                status: "completed"
            }
        })
        
        return {account: updatedAcc, transaction: updatedTrans}
    })

    
    return result
    
}


const withdrawMoney = async (amount, userID, accountNum) => {
    const targetAccount = await fetchAccount(accountNum, userID)

    if(targetAccount.balanceCents <= BigInt(amount) || amount <= 0) throw new Error
                            ("Withdraw Failed - Not Enough Balance or Invalid amount")


    // how do you prevent overdraft under concurrent requests?"). 
    // like if there were 2 withdraws at the same time @same account (race condition)
    // The real-world answer is doing the check inside the transaction with a row lock (SELECT ... FOR UPDATE), 
    // or relying on the DB constraint to fail the transaction.

    const result = await prisma.$transaction(async (tx) => {

        // since balanceCents is BigInt
        // amount is in regular number
        // if problem, use BigInt(amount)
        // 9/27 -> global conversion used

        const updatedAcc = await tx.account.update({
                                where: {
                                    accountNumber: accountNum
                                },
                                data: {
                                    balanceCents: {decrement: amount}
                                }
                            })

        const updatedTrans = await tx.transaction.create({
            data:{
                toAccountId: null,
                fromAccountId: updatedAcc.id,
                amountCents: amount,
                type: "withdrawal",
                status: "completed"
            }
        })
    
        return {account: updatedAcc, transaction: updatedTrans}
    })

    return result
}

const transferMoney = async (amount, userID, FromAccountNum, ToAccountNum) => {

    if (FromAccountNum == ToAccountNum) 
        throw new Error ("Transfer Failed - Cannot transfer to the same account")

    // fetchAccount already validates ownership
    const fromAccount = await fetchAccount(FromAccountNum, userID)

    // overdraft
    if(fromAccount.balanceCents <= BigInt(amount) || amount <= 0) throw new Error
                            ("Withdraw Failed - Not Enough Balance or Invalid amount")
    
    
    // the sender does not need to own the To account
    // can't reuse fetchAccount since it checks ownership
    // findUnique will do existance only
    // 12/11 -> finish transaction
    const toAccount = await prisma.account.findUnique({ where: {accountNumber: ToAccountNum}})
    if (!toAccount) throw new Error("Recipient's account not found")

    // how do you prevent overdraft under concurrent requests?"). 
    // like if there were 2 withdraws at the same time @same account (race condition)
    // The real-world answer is doing the check inside the transaction with a row lock (SELECT ... FOR UPDATE), 
    // or relying on the DB constraint to fail the transaction (latter used in this project)
    // Below is the actual transfer process
    const result = await prisma.$transaction(async (tx) => {
        
        const updatedFromAcc = await tx.account.update({
                                where: {
                                    accountNumber: accountNum
                                },
                                data: {
                                    balanceCents: {decrement: amount}
                                }
                            })

        const updatedToAcc = await tx.account.update({
                                where: {
                                    accountNumber: accountNum
                                },
                                data: {
                                    balanceCents: {increment: amount}
                                }
                            })


        const updatedTrans = await tx.transaction.create({
            data:{
                toAccountId: updatedToAcc.id,
                fromAccountId: updatedFromAcc.id,
                amountCents: amount,
                type: "transfer",
                status: "completed"
            }
        })
    
        return {account: updatedFromAcc, transaction: updatedTrans}
    })

    return result
}


module.exports = {depositMoney, withdrawMoney, transferMoney}