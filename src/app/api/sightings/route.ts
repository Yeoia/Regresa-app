import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const location = searchParams.get('location')
    const limit = searchParams.get('limit')
    
    let whereClause = {}
    
    if (location) {
      whereClause = {
        ...whereClause,
        OR: [
          { location: { contains: location, mode: 'insensitive' } },
          { additionalInfo: { contains: location, mode: 'insensitive' } }
        ]
      }
    }
    
    const sightings = await db.sighting.findMany({
      where: whereClause,
      orderBy: {
        createdAt: 'desc'
      },
      take: limit ? parseInt(limit) : undefined
    })
    
    return NextResponse.json(sightings)
  } catch (error) {
    console.error('Error fetching sightings:', error)
    return NextResponse.json(
      { error: 'Error fetching sightings' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    
    const {
      animalType,
      animalSize,
      animalColor,
      description,
      location,
      sightingDate,
      sightingTime,
      reporterName,
      reporterEmail,
      reporterPhone,
      sightingType,
      additionalInfo,
      imageUrl,
      latitude,
      longitude
    } = body
    
    // Validaciones básicas
    if (!animalType || !animalColor || !description || !location || !sightingDate) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      )
    }
    
    const sighting = await db.sighting.create({
      data: {
        animalType,
        animalSize,
        animalColor,
        description,
        location,
        sightingDate: new Date(sightingDate),
        sightingTime,
        reporterName,
        reporterEmail,
        reporterPhone,
        sightingType,
        additionalInfo,
        imageUrl,
        latitude: latitude ? parseFloat(latitude) : null,
        longitude: longitude ? parseFloat(longitude) : null
      }
    })
    
    // Buscar coincidencias potenciales con mascotas perdidas
    await findPotentialMatches(sighting)
    
    return NextResponse.json(sighting, { status: 201 })
  } catch (error) {
    console.error('Error creating sighting:', error)
    return NextResponse.json(
      { error: 'Error creating sighting report' },
      { status: 500 }
    )
  }
}

async function findPotentialMatches(sighting: any) {
  try {
    // Buscar mascotas perdidas en la misma área
    const lostPets = await db.lostPet.findMany({
      where: {
        location: {
          contains: sighting.location.split(',')[0], // Buscar por ciudad o área principal
          mode: 'insensitive'
        },
        petType: sighting.animalType,
        petColor: sighting.animalColor,
        status: 'active',
        lostDate: {
          lte: new Date(sighting.sightingDate.getTime() + 24 * 60 * 60 * 1000) // Permitir mascotas perdidas hasta 1 día después
        }
      },
      orderBy: {
        lostDate: 'desc'
      }
    })
    
    // Crear coincidencias potenciales
    for (const lostPet of lostPets) {
      // Calcular confianza básica basada en similitud
      let confidence = 0.3 // Base confidence
      
      if (sighting.animalSize === lostPet.petSize) confidence += 0.2
      if (sighting.animalColor.toLowerCase() === lostPet.petColor.toLowerCase()) confidence += 0.3
      
      // Si es del tipo "resembles-lost", aumentar confianza
      if (sighting.sightingType === 'resembles-lost') confidence += 0.2
      
      // Crear match si la confianza es suficiente
      if (confidence >= 0.5) {
        await db.match.create({
          data: {
            lostPetId: lostPet.id,
            sightingId: sighting.id,
            confidence,
            status: 'pending'
          }
        })
      }
    }
  } catch (error) {
    console.error('Error finding potential matches:', error)
  }
}