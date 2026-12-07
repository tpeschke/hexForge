// @ts-ignore
import express from 'express'
import { getCommunityMaps } from './mapController'

const mapRoutes = express.Router()

mapRoutes.get('/getAllCommunity', getCommunityMaps)

export default mapRoutes