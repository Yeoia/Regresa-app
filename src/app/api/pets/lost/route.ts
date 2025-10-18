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
    
    const lostPets = await db.lostPet.findMany({
      where: {
        ...whereClause,
        status: 'active'
      },
      orderBy: {
        createdAt: 'desc'
      },
      take: limit ? parseInt(limit) : undefined
    })
    
    return NextResponse.json(lostPets)
  } catch (error) {
    console.error('Error fetching lost pets:', error)
    return NextResponse.json(
      { error: 'Error fetching lost pets' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    
    const {
      petName,
      petType,
      petBreed,
      petSize,
      petColor,
      petAge,
      description,
      ownerName,
      ownerEmail,
      ownerPhone,
      location,
      lostDate,
      additionalInfo,
      imageUrl
    } = body
    
    // Validaciones básicas
    if (!petName || !petType || !petColor || !description || 
        !ownerName || !ownerEmail || !ownerPhone || !location || !lostDate) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      )
    }
    
    const lostPet = await db.lostPet.create({
      data: {
        petName,
        petType,
        petBreed,
        petSize,
        petColor,
        petAge,
        description,
        ownerName,
        ownerEmail,
        ownerPhone,
        location,
        lostDate: new Date(lostDate),
        additionalInfo,
        imageUrl,
        status: 'active'
      }
    })
    
    // Buscar coincidencias potenciales con avistamientos existentes
    await findPotentialMatches(lostPet)
    
    return NextResponse.json(lostPet, { status: 201 })
  } catch (error) {
    console.error('Error creating lost pet:', error)
    return NextResponse.json(
      { error: 'Error creating lost pet report' },
      { status: 500 }
    )
  }
}

async function findPotentialMatches(lostPet: any) {
  try {
    // Buscar avistamientos recientes en la misma área
    const recentSightings = await db.sighting.findMany({
      where: {
        location: {
          contains: lostPet.location.split(',')[0], // Buscar por ciudad o área principal
          mode: 'insensitive'
        },
        animalType: lostPet.petType,
        animalColor: lostPet.petColor,
        sightingDate: {
          gte: new Date(new Date(lostPet.lostDate).getTime() - 7 * 24 * 60 * 60 * 1000) // 7 días antes
        }
      },
      orderBy: {
        sightingDate: 'desc'
      }
    })
    
    // Crear coincidencias potenciales
    for (const sighting of recentSightings) {
      // Calcular confianza básica basada en similitud
      let confidence = 0.3 // Base confidence
      
      if (sighting.animalSize === lostPet.petSize) confidence += 0.2
      if (sighting.animalColor.toLowerCase() === lostPet.petColor.toLowerCase()) confidence += 0.3
      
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