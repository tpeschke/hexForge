// @ts-ignore
import express from 'express'
import { getFeaturedMaps, getCommunityMaps } from './mapController'

const mapRoutes = express.Router()

mapRoutes.get('/featured', getFeaturedMaps)
mapRoutes.get('/community', getCommunityMaps)

export default mapRoutes