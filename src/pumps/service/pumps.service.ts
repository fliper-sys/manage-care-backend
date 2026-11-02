import { Injectable } from '@nestjs/common';
import { CreatePumpDto } from '../dto/create-pump.dto';
import { UpdatePumpDto } from '../dto/update-pump.dto';

@Injectable()
export class PumpsService {
  create(createPumpDto: CreatePumpDto) {
    return 'This action adds a new pump';
  }

  findAll() {
    return `This action returns all pumps`;
  }

  findOne(id: number) {
    return `This action returns a #${id} pump`;
  }

  update(id: number, updatePumpDto: UpdatePumpDto) {
    return `This action updates a #${id} pump`;
  }

  remove(id: number) {
    return `This action removes a #${id} pump`;
  }
}
