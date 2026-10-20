import { Injectable } from '@nestjs/common';
import { CreateReorderDto } from './dto/create-reorder.dto';
import { UpdateReorderDto } from './dto/update-reorder.dto';

@Injectable()
export class ReordersService {
  create(createReorderDto: CreateReorderDto) {
    return 'This action adds a new reorder';
  }

  findAll() {
    return `This action returns all reorders`;
  }

  findOne(id: number) {
    return `This action returns a #${id} reorder`;
  }

  update(id: number, updateReorderDto: UpdateReorderDto) {
    return `This action updates a #${id} reorder`;
  }

  remove(id: number) {
    return `This action removes a #${id} reorder`;
  }
}
