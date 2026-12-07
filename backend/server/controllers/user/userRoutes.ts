// @ts-ignore
import express from 'express'
import { getUserView } from './userController'

const userRoutes = express.Router()

userRoutes.get('/community/:userID', getUserView)

export default userRoutes